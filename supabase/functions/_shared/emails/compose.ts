import type { SupabaseClient } from "npm:@supabase/supabase-js@2.121.0";

import type { Database } from "../database.types.ts";
import type { makeTrackError } from "../track-error.ts";
import {
  DASHBOARD_INVITATION,
  EMAIL_CATALOG,
  type EmailContent,
  type EmailKey,
  type EmailTemplate,
  EXAMPLE_CODE,
  EXAMPLE_LINK,
  SAMPLES_OF_WRITTEN_BY_PEOPLE,
  type WrittenByPeople,
} from "./catalog.ts";
import { UnsafeLinkError } from "./internal/links.ts";
import { type RenderedEmail, renderEmail } from "./internal/render.tsx";
import type { EmailFilling } from "./internal/values.ts";
import { type EmailCheck, validateEmail } from "./validate.ts";

type Catalog = typeof EMAIL_CATALOG;

type PrivatePart<K extends EmailKey> = Catalog[K]["action"] extends "link" | "code"
  ? "secret"
  : never;

export type WrittenValues<K extends EmailKey> = Record<
  Extract<Catalog[K]["variables"][number], WrittenByPeople>,
  string
>;

type OnlyTheSenderKnows<K extends EmailKey> = WrittenValues<K> & Record<PrivatePart<K>, string>;

interface Service {
  admin: SupabaseClient<Database>;
  trackError: ReturnType<typeof makeTrackError>;
}

const withoutButton = ({ body, ...original }: EmailContent): EmailContent => ({
  ...original,
  body: { ...body, content: body.content.filter(({ type }) => type !== "emailButton") },
  button_label: null,
  button_url: null,
});

const MAX_READ_MS = 1000;
const EXAMPLES: Record<EmailTemplate["action"], EmailFilling> = {
  link: { secret: EXAMPLE_LINK },
  code: { secret: EXAMPLE_CODE },
  own: {},
  none: {},
};

async function readContentInUse(
  key: EmailKey,
  admin: Service["admin"],
): Promise<EmailContent | null> {
  const { data, error } = await admin
    .from("email_template_versions")
    .select("subject, body, button_label, button_url")
    .eq("template_key", key)
    .order("version", { ascending: false })
    .limit(1)
    .abortSignal(AbortSignal.timeout(MAX_READ_MS))
    .maybeSingle();
  if (error) throw new Error(`it could not be read: ${error.message}`);
  if (!data || data.subject === null) return null;
  const check = validateEmail(key, data);
  if (!check.ok) {
    const fields = new Set(check.problems.map(({ field }) => field));
    throw new Error(`it has an error in: ${[...fields].join(", ")}`);
  }
  return check.content;
}

export async function prepareEmail<K extends EmailKey>(
  key: K,
  { admin, trackError }: Service,
): Promise<(values: OnlyTheSenderKnows<K>) => Promise<RenderedEmail>> {
  const template: EmailTemplate = EMAIL_CATALOG[key];
  const reportOriginal = (err: unknown, secret?: string) => {
    const reason = err instanceof Error ? err.message : String(err);
    trackError("the original email was used because the saved text could not be", {
      template_key: key,
      reason: secret ? reason.replaceAll(secret, "[private]") : reason,
    });
  };

  let edited: EmailContent | null = null;
  try {
    edited = await readContentInUse(key, admin);
  } catch (err) {
    reportOriginal(err);
  }
  return async (values) => {
    const filling: EmailFilling = values;
    try {
      if (edited) return await renderEmail(template, edited, filling);
    } catch (err) {
      reportOriginal(err, filling.secret);
    }
    try {
      return await renderEmail(template, template.original, filling);
    } catch (err) {
      if (template.action !== "own" || !(err instanceof UnsafeLinkError)) throw err;
      trackError("the original email went out without its button", {
        template_key: key,
        reason: err.message,
      });
      return renderEmail(template, withoutButton(template.original), filling);
    }
  };
}

export async function composeEmail<K extends EmailKey>(
  key: K,
  values: OnlyTheSenderKnows<K>,
  service: Service,
): Promise<RenderedEmail> {
  const fill = await prepareEmail(key, service);
  return fill(values);
}

export const composeDashboardInvitation = (secret: string): Promise<RenderedEmail> =>
  renderEmail(DASHBOARD_INVITATION, DASHBOARD_INVITATION.original, { secret });

export async function previewEmail(
  key: EmailKey,
  written: unknown,
): Promise<EmailCheck<{ html: string }>> {
  const check = validateEmail(key, written);
  if (!check.ok) return check;
  const template: EmailTemplate = EMAIL_CATALOG[key];
  const example = { ...SAMPLES_OF_WRITTEN_BY_PEOPLE, ...EXAMPLES[template.action] };
  try {
    const { html } = await renderEmail(template, check.content, example);
    return { ok: true, content: { html } };
  } catch (err) {
    if (!(err instanceof UnsafeLinkError)) throw err;
    return { ok: false, problems: [{ field: "body", message: err.message }] };
  }
}
