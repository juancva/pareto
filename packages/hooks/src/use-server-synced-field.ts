"use client";

import { useState } from "react";

interface UseServerSyncedFieldResult<T> {
  value: T;
  setValue: (next: T) => void;
  isDirty: boolean;
  /** Reset dirty flag and re-accept the next server value (call after a successful save). */
  resetDirty: () => void;
}

/**
 * Controlled form field that stays in sync with a server value (e.g. React Query
 * data refreshed by realtime), but yields to local edits as soon as the user
 * types. After a successful save, call `resetDirty()` so future server updates
 * can sync again.
 *
 * Implementation notes:
 * - Render-time sync (React 19 idiom) -- no useEffect + setState pattern.
 * - `undefined` sentinel for "never synced" distinguishes initial state from a
 *   real `null` server value, so non-null -> null transitions are absorbed.
 * - Dirty flag survives Tab transitions (focus-only guards leave a blur->focus
 *   window where activeElement is document.body and the input can be overwritten).
 *
 * Trade-off: once dirty, local state wins over any server update until
 * `resetDirty()` is called. If the user abandons edits and the value changes
 * elsewhere, the stale draft persists. Acceptable for personal/owner surfaces;
 * surfaces that show shared/multi-user data should add a "discard changes?"
 * banner instead.
 *
 * Type constraint: T is restricted to primitives because the render-time sync
 * uses reference equality (`!==`). Object types would re-sync on every render
 * (new reference each refetch) and trigger an infinite render loop.
 */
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
