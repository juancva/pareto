const relativeFormatter = new Intl.RelativeTimeFormat("en-US", { numeric: "always" });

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
  const seconds = Math.trunc((thenMs - nowMs) / 1000);
  if (seconds === 0) return "now";
  if (Math.abs(seconds) < 60) return relativeFormatter.format(seconds, "second");

  const minutes = Math.trunc(seconds / 60);
  if (Math.abs(minutes) < 60) return relativeFormatter.format(minutes, "minute");

  const hours = Math.trunc(minutes / 60);
  if (Math.abs(hours) < 24) return relativeFormatter.format(hours, "hour");

  return relativeFormatter.format(Math.trunc(hours / 24), "day");
}
