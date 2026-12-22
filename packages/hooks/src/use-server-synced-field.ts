"use client";

import { useState } from "react";

interface UseServerSyncedFieldResult<T> {
  value: T;
  setValue: (next: T) => void;
  isDirty: boolean;
  resetDirty: () => void;
}

export function useServerSyncedField<T extends string | number | boolean | null>(
  serverValue: T | undefined,
  fallback: T,
): UseServerSyncedFieldResult<T> {
  const [value, setLocalValue] = useState<T>(fallback);
  const [isDirty, setIsDirty] = useState(false);
  const [lastSynced, setLastSynced] = useState<T | undefined>(undefined);

  if (serverValue !== undefined && serverValue !== lastSynced) {
    setLastSynced(serverValue);
    if (!isDirty) setLocalValue(serverValue);
  }

  return {
    value,
    setValue: (next: T) => {
      setLocalValue(next);
      if (!isDirty) setIsDirty(true);
    },
    isDirty,
    resetDirty: () => setIsDirty(false),
  };
}
