"use client";

import { useSyncExternalStore } from "react";

export function neverChanges() {
  return () => undefined;
}

export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    neverChanges,
    () => true,
    () => false,
  );
}
