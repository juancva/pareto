"use client";

import { useState } from "react";

interface UseServerSyncedFieldResult<T> {
  value: T;
  setValue: (next: T) => void;
  isDirty: boolean;
  markSaved: (saved: T) => void;
  loadLatest: () => void;
}

export function useServerSyncedField<T extends string | number | boolean | null>(
  serverValue: T | undefined,
  fallback: T,
): UseServerSyncedFieldResult<T> {
  const [field, setField] = useState({ value: fallback, isDirty: false });
  const [lastSynced, setLastSynced] = useState<T | undefined>(undefined);

  if (serverValue !== undefined && serverValue !== lastSynced) {
    setLastSynced(serverValue);
    if (!field.isDirty) setField({ value: serverValue, isDirty: false });
  }

  return {
    ...field,
    setValue: (next: T) => setField({ value: next, isDirty: true }),
    markSaved: (saved: T) =>
      setField((current) => (current.value === saved ? { ...current, isDirty: false } : current)),
    loadLatest: () => setField({ value: serverValue ?? fallback, isDirty: false }),
  };
}
