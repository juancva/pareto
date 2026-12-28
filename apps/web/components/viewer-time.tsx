"use client";

import {
  formatDate,
  formatDateLong,
  formatDateTime,
  formatRelativeTime,
  isRecent,
} from "@repo/utils";
import { useIsHydrated } from "@/lib/hooks/use-is-hydrated";
import { useViewerTimeZone } from "@/lib/hooks/use-viewer-time-zone";

export function LocalDate({ iso }: { iso: string }) {
  return <>{formatDateLong(iso, useViewerTimeZone())}</>;
}

export function LocalDateTime({ iso }: { iso: string }) {
  return <>{formatDateTime(iso, useViewerTimeZone())}</>;
}

export function RelativeTime({ iso }: { iso: string }) {
  const timeZone = useViewerTimeZone();
  if (!useIsHydrated()) return <LocalDateTime iso={iso} />;
  return <>{isRecent(iso) ? formatRelativeTime(iso) : formatDate(iso, timeZone)}</>;
}
