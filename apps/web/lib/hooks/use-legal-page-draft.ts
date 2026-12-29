"use client";

import { useState } from "react";
import { useLegalDraft } from "@/components/admin/legal-drafts-provider";
import type { LegalSlug } from "@/lib/legal/legal-pages";

interface LegalPageVersion {
  content: string;
  updatedAt: string | null;
}

const timeOf = (updatedAt: string | null) => (updatedAt ? Date.parse(updatedAt) : 0);

export function useLegalPageDraft(slug: LegalSlug, { content, updatedAt }: LegalPageVersion) {
  const { draft, updateDraft } = useLegalDraft(slug);
  const [loaded, setLoaded] = useState({ content, updatedAt, revision: 0 });

  const showLatest = () =>
    setLoaded(({ revision }) => ({ content, updatedAt, revision: revision + 1 }));

  if (!draft && timeOf(updatedAt) > timeOf(loaded.updatedAt)) showLatest();

  const expectedUpdatedAt = draft ? draft.expectedUpdatedAt : loaded.updatedAt;

  function loadLatest() {
    showLatest();
    updateDraft(() => undefined);
  }

  function markSaved(saved: LegalPageVersion) {
    setLoaded(({ revision }) => ({ ...saved, revision }));
    updateDraft((current) =>
      current && current.content !== saved.content
        ? { ...current, expectedUpdatedAt: saved.updatedAt }
        : undefined,
    );
  }

  return {
    content: draft?.content ?? loaded.content,
    expectedUpdatedAt,
    revision: loaded.revision,
    setDraft: (next: string) =>
      updateDraft((current) => ({
        content: next,
        expectedUpdatedAt: current ? current.expectedUpdatedAt : loaded.updatedAt,
      })),
    loadLatest,
    markSaved,
  };
}
