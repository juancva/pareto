"use client";

import { useState } from "react";

interface LegalPageVersion {
  content: string;
  updatedAt: string | null;
}

export function useLegalPageDraft({ content, updatedAt }: LegalPageVersion) {
  const [loaded, setLoaded] = useState({ content, updatedAt, revision: 0 });
  const [seenUpdatedAt, setSeenUpdatedAt] = useState(updatedAt);
  const [draft, setDraft] = useState<string | null>(null);

  function loadLatest() {
    setLoaded(({ revision }) => ({ content, updatedAt, revision: revision + 1 }));
    setDraft(null);
  }

  if (updatedAt !== seenUpdatedAt) {
    setSeenUpdatedAt(updatedAt);
    if (draft === null && updatedAt !== loaded.updatedAt) loadLatest();
  }

  function markSaved(saved: LegalPageVersion) {
    setLoaded(({ revision }) => ({ ...saved, revision }));
    setDraft((current) => (current === saved.content ? null : current));
  }

  return {
    content: draft ?? loaded.content,
    expectedUpdatedAt: loaded.updatedAt,
    revision: loaded.revision,
    setDraft,
    loadLatest,
    markSaved,
  };
}
