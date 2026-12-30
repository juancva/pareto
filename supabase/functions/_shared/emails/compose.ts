import type { SupabaseClient } from "npm:@supabase/supabase-js@2.121.0";

import type { Database } from "../database.types.ts";
import type { makeTrackError } from "../track-error.ts";
import { EMAIL_CATALOG, type EmailContent, type EmailKey } from "./catalog.ts";
import { UnsafeLinkError } from "./internal/links.ts";
import { type RenderedEmail, renderEmail } from "./internal/render.tsx";
import { type EmailCheck, validateEmail } from "./validate.ts";

interface EmailToSend {
  key: EmailKey;
  secret: string;
}

interface Service {
  admin: SupabaseClient<Database>;
  trackError: ReturnType<typeof makeTrackError>;
}

const MAX_READ_MS = 1000;
const EXAMPLE_LINK = "https://app.example.com/example-of-the-private-link";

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
  if (!check.ok) throw new Error(check.problems.map(({ message }) => message).join(" "));
  return check.content;
}

export async function composeEmail(
  { key, secret }: EmailToSend,
  { admin, trackError }: Service,
): Promise<RenderedEmail> {
  const template = EMAIL_CATALOG[key];
  try {
    const edited = await readContentInUse(key, admin);
    if (edited) return await renderEmail(template, edited, secret);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    trackError("the original email went out in place of the saved text", {
      template_key: key,
      reason: reason.replaceAll(secret, "[private]"),
    });
  }
  return renderEmail(template, template.original, secret);
}

export async function previewEmail(
  key: EmailKey,
  written: unknown,
): Promise<EmailCheck<{ html: string }>> {
  const check = validateEmail(key, written);
  if (!check.ok) return check;
  try {
    const { html } = await renderEmail(EMAIL_CATALOG[key], check.content, EXAMPLE_LINK);
    return { ok: true, content: { html } };
  } catch (err) {
    if (!(err instanceof UnsafeLinkError)) throw err;
    return { ok: false, problems: [{ field: "body", message: err.message }] };
  }
}
