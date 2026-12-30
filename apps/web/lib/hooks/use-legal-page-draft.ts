"use client";

import { useState } from "react";
import { useLegalDraft } from "@/components/admin/legal-drafts-provider";
import { useSaveLegalPage } from "@/lib/hooks/use-save-legal-page";
import type { LegalSlug } from "@/lib/legal/legal-pages";

const timeOf = (updatedAt: string | null) => (updatedAt ? Date.parse(updatedAt) : 0);

export function useLegalPageDraft(
  slug: LegalSlug,
  { content, updatedAt }: { content: string; updatedAt: string | null },
) {
  const { mutateAsync, isPending, error } = useSaveLegalPage();
  const { draft, updateDraft } = useLegalDraft(slug);
  const [loaded, setLoaded] = useState({
    content: draft ? draft.savedContent : content,
    updatedAt: draft ? draft.expectedUpdatedAt : updatedAt,
    revision: 0,
  });

  const shown = draft?.content ?? loaded.content;

  const showLatest = () =>
    setLoaded(({ revision }) => ({
      content,
      updatedAt,
      revision: content === shown ? revision : revision + 1,
    }));

  if (!draft && timeOf(updatedAt) > timeOf(loaded.updatedAt)) showLatest();

  function loadLatest() {
    showLatest();
    updateDraft(() => undefined);
  }

  const setContent = (next: string, before: string) =>
    updateDraft((current) => ({
      savedContent: before,
      expectedUpdatedAt: loaded.updatedAt,
      isSaving: false,
      ...current,
      content: next,
    }));

  const setSaving = (isSaving: boolean) =>
    updateDraft((current) => current && { ...current, isSaving });

  async function save(): Promise<boolean> {
    const expectedUpdatedAt = draft ? draft.expectedUpdatedAt : loaded.updatedAt;
    setSaving(true);
    const saved = await mutateAsync({ slug, contentHtml: shown, expectedUpdatedAt }).catch(
      () => null,
    );
    if (!saved) {
      setSaving(false);
      return false;
    }
    setLoaded(({ revision }) => ({
      content: saved.contentHtml,
      updatedAt: saved.updatedAt,
      revision,
    }));
    updateDraft(
      (current) =>
        current && {
          ...current,
          savedContent: current.isSaving ? shown : current.savedContent,
          expectedUpdatedAt: saved.updatedAt,
          isSaving: false,
        },
    );
    return true;
  }

  return {
    content: shown,
    revision: loaded.revision,
    setContent,
    loadLatest,
    save,
    isSaving: isPending,
    error,
  };
}
