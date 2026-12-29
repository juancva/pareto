"use client";

import { useState } from "react";

export function useServerSyncedField(serverValue: string | null) {
  const [draft, setDraft] = useState<{ value: string } | null>(null);

  const current = serverValue ?? "";

  return {
    value: draft ? draft.value : current,
    isDirty: draft !== null,
    setValue: (value: string) => setDraft(value === current ? null : { value }),
    markSaved: (saved: string) =>
      setDraft((latest) => {
        const typed = latest ? latest.value : current;
        return typed === saved ? null : { value: typed };
      }),
    loadLatest: () => setDraft(null),
  };
}
