import { formatDate, formatDateLong, formatDateTime } from "./format-date";

const relativeFormatter = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });

function toInstant(value: Date | string | number): number {
  const d = value instanceof Date ? value : new Date(value);
  return d.getTime();
}

/**
 * Human-readable relative time (e.g. "2 hours ago", "yesterday") using en-US.
 * Returns empty string if the value is not a valid date.
 */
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
  if (Math.abs(diffDay) < 30) {
    return relativeFormatter.format(diffDay, "day");
  }

  const diffMonth = Math.round(diffDay / 30);
  if (Math.abs(diffMonth) < 12) {
    return relativeFormatter.format(diffMonth, "month");
  }

  const diffYear = Math.round(diffDay / 365);
  return relativeFormatter.format(diffYear, "year");
}

export type UpdatedAtPhraseLayout = "admin" | "public";

export type FormatUpdatedAtPhraseOptions = {
  mode: "absolute" | "relative" | "auto";
  /** Used when mode is absolute, or when auto picks absolute. Default "datetime". */
  absolutePreset?: "datetime" | "date" | "dateLong";
  updatedBy?: string | null;
  /** For mode "auto": relative wording when the timestamp is within this many full days. Default 7. */
  thresholdDays?: number;
  /** Fixed clock for tests. */
  now?: Date;
  layout: UpdatedAtPhraseLayout;
};

function isBlank(iso: string | null | undefined): boolean {
  return iso == null || String(iso).trim() === "";
}

function absolutePiece(preset: "datetime" | "date" | "dateLong", d: Date): string {
  switch (preset) {
    case "date":
      return formatDate(d);
    case "dateLong":
      return formatDateLong(d);
    default:
      return formatDateTime(d);
  }
}

/**
 * Single sentence for "last updated" (admin or public legal copy).
 * Returns null when there is no timestamp or the value is not parseable.
 */
export function formatUpdatedAtPhrase(
  iso: string | null | undefined,
  options: FormatUpdatedAtPhraseOptions,
): string | null {
  if (isBlank(iso)) return null;

  const d = new Date(iso as string);
  if (Number.isNaN(d.getTime())) return null;

  const now = options.now ?? new Date();
  const preset = options.absolutePreset ?? "datetime";
  const thresholdDays = options.thresholdDays ?? 7;
  const thresholdMs = thresholdDays * 86_400_000;
  const ageMs = now.getTime() - d.getTime();

  let useRelative = options.mode === "relative";
  if (options.mode === "auto") {
    useRelative = ageMs >= 0 && ageMs < thresholdMs;
  }

  const by = options.updatedBy?.trim();
  const byClause = by ? ` by ${by}` : "";

  if (useRelative) {
    const rel = formatRelativeTime(d, { now });
    if (!rel) return null;
    if (options.layout === "admin") {
      return by ? `Last updated${byClause} ${rel}` : `Last updated ${rel}`;
    }
    return `Last updated: ${rel}`;
  }

  const abs = absolutePiece(preset, d);
  if (options.layout === "admin") {
    return `Last updated${byClause} on ${abs}`;
  }
  return `Last updated: ${abs}`;
}
