type DateInput = Date | string | number | null | undefined;

export function formatDate(value: DateInput, timeZone: string): string {
  return format(value, { month: "short", day: "numeric", year: "numeric", timeZone });
}

export function formatDateLong(value: DateInput, timeZone: string): string {
  return format(value, { month: "long", day: "numeric", year: "numeric", timeZone });
}

export function formatDateTime(value: DateInput, timeZone: string): string {
  return format(value, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  });
}

export function formatExactDateTime(value: DateInput, timeZone: string): string {
  return format(value, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
    timeZone,
  });
}

function format(value: DateInput, options: Intl.DateTimeFormatOptions): string {
  const d = toDate(value);
  return d ? sameInEveryBrowser(new Intl.DateTimeFormat("en-US", options).format(d)) : "";
}

function sameInEveryBrowser(date: string): string {
  return date.replace(" at ", ", ").replaceAll("\u202f", " ");
}

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined) return null;
  const d = value instanceof Date ? value : new Date(value as string | number);
  if (isNaN(d.getTime())) return null;
  return d;
}
