import { formatDate, formatDateLong, formatDateTime } from "./format-date";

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

export type UpdatedAtPhraseLayout = "admin" | "public";

export type FormatUpdatedAtPhraseOptions = {
  mode: "absolute" | "auto";
  absolutePreset?: "datetime" | "date" | "dateLong";
  updatedBy?: string | null;
  now?: Date;
  layout: UpdatedAtPhraseLayout;
  timeZone: string;
};

function toValidDate(iso: string | null | undefined): Date | null {
  if (!iso?.trim()) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

function absolutePiece(
  preset: "datetime" | "date" | "dateLong",
  d: Date,
  timeZone: string,
): string {
  switch (preset) {
    case "date":
      return formatDate(d, timeZone);
    case "dateLong":
      return formatDateLong(d, timeZone);
    case "datetime":
      return formatDateTime(d, timeZone);
  }
}

export function formatUpdatedAtPhrase(
  iso: string | null | undefined,
  options: FormatUpdatedAtPhraseOptions,
): string | null {
  const d = toValidDate(iso);
  if (!d) return null;

  const now = options.now ?? new Date();
  const preset = options.absolutePreset ?? "datetime";
  const by = options.updatedBy?.trim();
  const byClause = by ? ` by ${by}` : "";

  if (options.mode === "auto" && isRecent(d, now)) {
    const rel = formatRelativeTime(d, { now });
    if (options.layout === "admin") {
      return by ? `Last updated${byClause} ${rel}` : `Last updated ${rel}`;
    }
    return `Last updated: ${rel}`;
  }

  const abs = absolutePiece(preset, d, options.timeZone);
  if (options.layout === "admin") {
    return `Last updated${byClause} on ${abs}`;
  }
  return `Last updated: ${abs}`;
}
