"use client";

import { useState } from "react";

export function useServerSyncedField<T extends string | number | boolean | null>(
  serverValue: T | undefined,
  fallback: T,
) {
  const [draft, setDraft] = useState<{ value: T } | null>(null);

  const current = serverValue ?? fallback;

  return {
    value: draft ? draft.value : current,
    isDirty: draft !== null,
    setValue: (value: T) => setDraft(value === current ? null : { value }),
    markSaved: (saved: T) =>
      setDraft((latest) => {
        const typed = latest ? latest.value : current;
        return typed === saved ? null : { value: typed };
      }),
    loadLatest: () => setDraft(null),
  };
}
