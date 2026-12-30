import type { EmailVersion } from "@repo/hooks";
import {
  EMAIL_CATALOG,
  EMAIL_VARIABLES,
  type EmailContent,
  type EmailKey,
  type EmailTemplate,
  isEmailKey,
} from "../../../../supabase/functions/_shared/emails/catalog.ts";
import {
  type EmailProblem,
  validateEmailToSave,
} from "../../../../supabase/functions/_shared/emails/validate.ts";

export { isEmailKey, validateEmailToSave };
export type { EmailContent, EmailKey, EmailProblem };

export type EmailDraft = Omit<EmailContent, "body"> & {
  name: string;
  body: { type?: string };
};

export interface EmailInUse {
  key: EmailKey;
  version: number;
  written: EmailDraft;
  lastEdit: { at: string; by: string | null } | null;
}

const EMAIL_KEYS = Object.keys(EMAIL_CATALOG).filter(isEmailKey);

export const emailTemplate = (key: EmailKey): EmailTemplate => EMAIL_CATALOG[key];

export const EMAIL_NAMES = Object.fromEntries(
  EMAIL_KEYS.map((key) => [key, emailTemplate(key).name]),
);

export const variablesOf = (key: EmailKey) =>
  emailTemplate(key).variables.map((name) => ({
    code: `{{${name}}}`,
    label: EMAIL_VARIABLES[name].label,
  }));

export function emailInUse(key: EmailKey, saved: readonly EmailVersion[]): EmailInUse {
  const { name, original } = emailTemplate(key);
  const latest = saved.find((version) => version.key === key);
  return {
    key,
    version: latest?.version ?? 0,
    written: { name: latest?.name ?? name, ...(latest?.edited ?? original) },
    lastEdit: latest ? { at: latest.publishedAt, by: latest.publishedByName } : null,
  };
}

export const emailsInUse = (saved: readonly EmailVersion[]): EmailInUse[] =>
  EMAIL_KEYS.map((key) => emailInUse(key, saved));
