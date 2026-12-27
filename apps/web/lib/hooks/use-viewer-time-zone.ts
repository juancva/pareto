"use client";

import { useSyncExternalStore } from "react";

const HYDRATION_TIME_ZONE = "UTC";

function neverChanges() {
  return () => undefined;
}

function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function useViewerTimeZone(): string {
  return useSyncExternalStore(neverChanges, browserTimeZone, () => HYDRATION_TIME_ZONE);
}
