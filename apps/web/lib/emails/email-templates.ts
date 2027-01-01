import type { EmailVersion } from "@repo/hooks";
import {
  EMAIL_CATALOG,
  EMAIL_SEND_SETTINGS,
  EMAIL_VARIABLES,
  type EmailAction,
  type EmailContent,
  type EmailKey,
  type EmailTemplate,
  EXAMPLE_CODE,
  EXAMPLE_LINK,
  isEmailKey,
} from "../../../../supabase/functions/_shared/emails/catalog.ts";
import {
  BLOCKS_OF_ACTION,
  type EmailProblem,
  type EmailTextField,
  isSameEmail,
  linkAsSaved,
  linkAsWritten,
  linkProblem,
  nameProblem,
  subjectAsSent,
  SUPPORT_LINK,
  validateEmail,
  validateEmailToSave,
  variablesOfField,
} from "../../../../supabase/functions/_shared/emails/validate.ts";

export {
  BLOCKS_OF_ACTION,
  EMAIL_SEND_SETTINGS,
  EXAMPLE_CODE,
  EXAMPLE_LINK,
  isEmailKey,
  isSameEmail,
  linkAsSaved,
  linkAsWritten,
  linkProblem,
  nameProblem,
  subjectAsSent,
  SUPPORT_LINK,
  validateEmailToSave,
};
export type { EmailAction, EmailContent, EmailKey, EmailProblem, EmailTemplate, EmailTextField };

export type EmailText = Omit<EmailContent, "body"> & { body: { type?: string } };

export type EmailDraft = EmailText & { name: string };

export const ORIGINAL_VERSION = 0;

export interface EmailInUse {
  key: EmailKey;
  version: number;
  versionInUse: number;
  written: EmailDraft;
  hasError: boolean;
  lastEdit: { at: string; by: string } | null;
}

const EMAIL_KEYS = Object.keys(EMAIL_CATALOG).filter(isEmailKey);

export const emailTemplate = (key: EmailKey): EmailTemplate => EMAIL_CATALOG[key];

export const EMAIL_CATEGORIES = [...new Set(EMAIL_KEYS.map((key) => emailTemplate(key).category))];

export const variablesOf = (key: EmailKey, field: EmailTextField) =>
  variablesOfField(emailTemplate(key), field).map((name) => ({
    code: `{{${name}}}`,
    label: EMAIL_VARIABLES[name].label,
  }));

export const authorOf = ({ publishedByName }: Pick<EmailVersion, "publishedByName">) =>
  publishedByName ?? "Deleted user";

export function emailInUse(key: EmailKey, saved: readonly EmailVersion[]): EmailInUse {
  const { name, original } = emailTemplate(key);
  const latest = saved.find((version) => version.key === key);
  const edited = latest?.edited;
  const version = latest?.version ?? ORIGINAL_VERSION;
  const hasError = edited ? !validateEmail(key, edited).ok : false;
  return {
    key,
    version,
    versionInUse: hasError ? ORIGINAL_VERSION : version,
    written: { name: latest?.name ?? name, ...(edited ?? original) },
    hasError,
    lastEdit: latest ? { at: latest.publishedAt, by: authorOf(latest) } : null,
  };
}

export const emailsInUse = (saved: readonly EmailVersion[]): EmailInUse[] =>
  EMAIL_KEYS.map((key) => emailInUse(key, saved));
