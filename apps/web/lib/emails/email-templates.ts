import type { EmailVersion } from "@repo/hooks";
import {
  EMAIL_CATALOG,
  EMAIL_SEND_SETTINGS,
  EMAIL_VARIABLES,
  type EmailAction,
  type EmailContent,
  type EmailKey,
  type EmailSendSetting,
  type EmailTemplate,
  isEmailKey,
  isWrittenByPeople,
} from "../../../../supabase/functions/_shared/emails/catalog.ts";
import {
  BLOCKS_OF_ACTION,
  type EmailProblem,
  isSameEmail,
  linkAsSaved,
  linkAsWritten,
  linkProblem,
  nameProblem,
  validateEmail,
  validateEmailToSave,
} from "../../../../supabase/functions/_shared/emails/validate.ts";

export {
  BLOCKS_OF_ACTION,
  EMAIL_SEND_SETTINGS,
  isEmailKey,
  isSameEmail,
  linkAsSaved,
  linkAsWritten,
  linkProblem,
  nameProblem,
  validateEmailToSave,
};
export type { EmailAction, EmailContent, EmailKey, EmailProblem, EmailSendSetting };

export type EmailText = Omit<EmailContent, "body"> & { body: { type?: string } };

export type EmailDraft = EmailText & { name: string };

export const ORIGINAL_VERSION = 0;

export interface EmailInUse {
  key: EmailKey;
  version: number;
  versionInUse: number;
  written: EmailDraft;
  hasError: boolean;
  lastEdit: { at: string; by: string | null } | null;
}

const EMAIL_KEYS = Object.keys(EMAIL_CATALOG).filter(isEmailKey);

export const emailTemplate = (key: EmailKey): EmailTemplate => EMAIL_CATALOG[key];

export const EMAIL_CATEGORIES = [...new Set(EMAIL_KEYS.map((key) => emailTemplate(key).category))];

const listed = (name: keyof typeof EMAIL_VARIABLES) => ({
  code: `{{${name}}}`,
  label: EMAIL_VARIABLES[name].label,
});

export const variablesOf = (key: EmailKey) => emailTemplate(key).variables.map(listed);

export const variablesOfOneLine = (key: EmailKey) =>
  emailTemplate(key)
    .variables.filter((name) => !isWrittenByPeople(name))
    .map(listed);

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
    lastEdit: latest ? { at: latest.publishedAt, by: latest.publishedByName } : null,
  };
}

export const emailsInUse = (saved: readonly EmailVersion[]): EmailInUse[] =>
  EMAIL_KEYS.map((key) => emailInUse(key, saved));
