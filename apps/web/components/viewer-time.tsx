"use client";

import {
  formatDate,
  formatDateLong,
  formatDateTime,
  formatRelativeTime,
  isRecent,
} from "@repo/utils";
import { useMinuteClock } from "@/lib/hooks/use-minute-clock";
import { useViewerTimeZone } from "@/lib/hooks/use-viewer-time-zone";

export function LocalDate({ iso }: { iso: string }) {
  return <>{formatDateLong(iso, useViewerTimeZone())}</>;
}

export function LocalDateTime({ iso }: { iso: string }) {
  return <>{formatDateTime(iso, useViewerTimeZone())}</>;
}

export function RelativeTime({ iso }: { iso: string }) {
  const timeZone = useViewerTimeZone();
  const minute = useMinuteClock();
  if (minute === null) return <LocalDateTime iso={iso} />;

  const now = new Date(Math.max(minute, Date.parse(iso)));
  return <>{isRecent(iso, now) ? formatRelativeTime(iso, { now }) : formatDate(iso, timeZone)}</>;
}
