"use client";

import { useState } from "react";
import { env } from "@/lib/env";
import { toast } from "@/components/ui/sonner";
import {
  type EmailDraft,
  type EmailInUse,
  type EmailProblem,
  type EmailText,
  isSameEmail,
  nameProblem,
  validateEmailToSave,
} from "@/lib/emails/email-templates";
import { useSaveEmail } from "@/lib/hooks/use-save-email";
import { useSaveFailure } from "@/lib/hooks/use-save-failure";

const isSame = (one: EmailDraft, other: EmailDraft) =>
  one.name.trim() === other.name.trim() && isSameEmail(one, other);

export const SAVED_TOAST = "email-saved";

export type EmailForm = ReturnType<typeof useEmailForm>;

export function useEmailForm(email: EmailInUse) {
  const [base, setBase] = useState<Pick<EmailInUse, "version" | "written">>(email);
  const [draft, setDraft] = useState<EmailDraft | null>(null);
  const [versionAtLastChange, setVersionAtLastChange] = useState(email.version);
  const { mutate, reset, isPending, error } = useSaveEmail();

  const isBehind = versionAtLastChange > base.version;
  const isDirty = draft !== null && (isPending || isBehind || !isSame(draft, base.written));
  if (!isDirty && email.version > base.version) {
    setBase(email);
    setDraft(null);
  }

  const written = draft ?? base.written;
  const { name, ...content } = written;
  const check = validateEmailToSave(email.key, content, env.NEXT_PUBLIC_SITE_URL);
  const problems = check.ok ? [] : check.problems;
  const valid = check.ok ? check.content : null;

  return {
    written,
    valid,
    isDirty,
    isSaving: isPending,
    hasNewerVersion: isDirty && !isPending && email.version > base.version,
    canSave: isDirty && valid !== null && nameProblem(name) === null && !isPending,
    problemsOf: (field: EmailProblem["field"]) =>
      problems.filter((problem) => problem.field === field).map(({ message }) => message),
    change: (changes: Partial<EmailDraft>) => {
      setDraft((current) => ({ ...(current ?? base.written), ...changes }));
      setVersionAtLastChange(email.version);
    },
    holds: (text: EmailText) => isSameEmail(text, content),
    save: () => {
      if (!valid) return;
      mutate(
        { key: email.key, name, version: base.version, content: valid },
        {
          onSuccess: ({ version }) => {
            setBase({ version, written: { name, ...valid } });
            setDraft((current) => (current === draft ? null : current));
            toast.success("Email saved.", { id: SAVED_TOAST });
          },
        },
      );
    },
    loadLatest: () => {
      setDraft(null);
      reset();
    },
    ...useSaveFailure(error),
  };
}
