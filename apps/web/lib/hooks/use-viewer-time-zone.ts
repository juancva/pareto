"use client";

import { useSyncExternalStore } from "react";
import { neverChanges } from "@/lib/hooks/use-is-hydrated";

const HYDRATION_TIME_ZONE = "UTC";

function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function useViewerTimeZone(): string {
  return useSyncExternalStore(neverChanges, browserTimeZone, () => HYDRATION_TIME_ZONE);
}
