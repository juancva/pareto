"use client";

import { useSyncExternalStore } from "react";

function neverChanges() {
  return () => undefined;
}

export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    neverChanges,
    () => true,
    () => false,
  );
}
