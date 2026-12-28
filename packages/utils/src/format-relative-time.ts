const relativeFormatter = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });

function toInstant(value: Date | string | number): number {
  const d = value instanceof Date ? value : new Date(value);
  return d.getTime();
}

const RECENT_MS = 7 * 86_400_000;

export function isRecent(value: Date | string | number, now = new Date()): boolean {
  return now.getTime() - toInstant(value) < RECENT_MS;
}

export function formatRelativeTime(
  value: Date | string | number,
  options?: { now?: Date },
): string {
  const thenMs = toInstant(value);
  if (Number.isNaN(thenMs)) return "";

  const nowMs = (options?.now ?? new Date()).getTime();
  const diffSec = Math.round((thenMs - nowMs) / 1000);

  if (Math.abs(diffSec) < 60) {
    return relativeFormatter.format(diffSec, "second");
  }

  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) {
    return relativeFormatter.format(diffMin, "minute");
  }

  const diffHour = Math.round(diffMin / 60);
  if (Math.abs(diffHour) < 24) {
    return relativeFormatter.format(diffHour, "hour");
  }

  const diffDay = Math.round(diffHour / 24);
  return relativeFormatter.format(diffDay, "day");
}
