"use client";

import { useState } from "react";
import { useEditVersion } from "@repo/hooks";
import { toast } from "@/components/ui/sonner";
import {
  type EmailDraft,
  type EmailInUse,
  emailTemplate,
  type EmailProblem,
  type EmailText,
  validateEmailToSave,
} from "@/lib/emails/email-templates";
import { useSaveEmail } from "@/lib/hooks/use-save-email";
import { useSaveFailure } from "@/lib/hooks/use-save-failure";

const isSame = (one: EmailDraft, other: EmailDraft) =>
  JSON.stringify(one) === JSON.stringify(other);

export function useEmailForm(email: EmailInUse) {
  const { mutateAsync, isPending, error } = useSaveEmail();
  const [draft, setDraft] = useState<EmailDraft | null>(null);
  const [saved, setSaved] = useState<{ draft: EmailDraft; version: number } | null>(null);
  const { version, continueFrom } = useEditVersion(email.version, draft !== null);

  const isSaved = draft !== null && draft === saved?.draft;
  if (isSaved && email.version >= saved.version) setDraft(null);

  const { name, ...content } = draft ?? email.written;
  const check = validateEmailToSave(email.key, content);
  const problems = check.ok ? [] : check.problems;
  const valid = check.ok ? (check.content ?? emailTemplate(email.key).original) : null;
  const isDirty = draft !== null && !isSaved;

  const change = (changes: Partial<EmailDraft>) =>
    setDraft((current) => {
      const next = { ...(current ?? email.written), ...changes };
      return isSame(next, email.written) ? null : next;
    });

  function restore(text: EmailText) {
    continueFrom(Math.max(version, email.version));
    change(text);
  }

  async function save() {
    if (!draft || !valid) return;
    const submitted = { key: email.key, name: name.trim(), version, content: valid };
    const stored = await mutateAsync(submitted).catch(() => null);
    if (!stored) return;
    setSaved({ draft, version: stored.version });
    continueFrom(stored.version);
    toast.success("Email saved.");
  }

  return {
    written: draft ?? email.written,
    valid,
    isDirty,
    isSaving: isPending,
    canSave: isDirty && valid !== null && name.trim() !== "" && !isPending,
    problemsOf: (field: EmailProblem["field"]) =>
      problems.filter((problem) => problem.field === field).map(({ message }) => message),
    change,
    holds: (text: EmailText) => isSame({ name, ...text }, { name, ...content }),
    restore,
    save,
    loadLatest: () => setDraft(null),
    ...useSaveFailure(error),
  };
}
