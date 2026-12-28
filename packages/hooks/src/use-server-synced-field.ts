"use client";

import { useState } from "react";

export function useServerSyncedField<T extends string | number | boolean | null>(
  serverValue: T | undefined,
  fallback: T,
) {
  const [draft, setDraft] = useState<{ value: T } | null>(null);

  return {
    value: draft ? draft.value : (serverValue ?? fallback),
    isDirty: draft !== null,
    setValue: (value: T) => setDraft({ value }),
    markSaved: (saved: T) => setDraft((current) => (current?.value === saved ? null : current)),
    loadLatest: () => setDraft(null),
  };
}
