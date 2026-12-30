"use client";

import { useState } from "react";
import { useLegalDraft } from "@/components/admin/legal-drafts-provider";
import type { LegalPage } from "@repo/hooks";
import type { LegalSlug } from "@/lib/legal/legal-pages";

const timeOf = (updatedAt: string | null) => (updatedAt ? Date.parse(updatedAt) : 0);

export function useLegalPageDraft(
  slug: LegalSlug,
  { content, updatedAt }: { content: string; updatedAt: string | null },
) {
  const { draft, updateDraft } = useLegalDraft(slug);
  const [loaded, setLoaded] = useState({ content, updatedAt, revision: 0 });

  const shown = draft?.content ?? loaded.content;

  const showLatest = () =>
    setLoaded(({ revision }) => ({
      content,
      updatedAt,
      revision: content === shown ? revision : revision + 1,
    }));

  if (!draft && timeOf(updatedAt) > timeOf(loaded.updatedAt)) showLatest();

  const expectedUpdatedAt = draft ? draft.expectedUpdatedAt : loaded.updatedAt;

  function loadLatest() {
    showLatest();
    updateDraft(() => undefined);
  }

  function markSaved(submitted: string, saved: Pick<LegalPage, "contentHtml" | "updatedAt">) {
    setLoaded(({ revision }) => ({
      content: saved.contentHtml,
      updatedAt: saved.updatedAt,
      revision,
    }));
    updateDraft((current) => {
      if (!current) return undefined;
      const savedContent = current.isSaving ? submitted : current.savedContent;
      if (current.content === savedContent) return undefined;
      return { ...current, savedContent, expectedUpdatedAt: saved.updatedAt, isSaving: false };
    });
  }

  const setSaving = (isSaving: boolean) =>
    updateDraft((current) => current && { ...current, isSaving });

  return {
    content: shown,
    expectedUpdatedAt,
    revision: loaded.revision,
    setDraft: (next: string, before: string) =>
      updateDraft((current) => ({
        savedContent: before,
        expectedUpdatedAt: loaded.updatedAt,
        isSaving: false,
        ...current,
        content: next,
      })),
    setSaving,
    loadLatest,
    markSaved,
  };
}
