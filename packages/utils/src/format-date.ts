const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

const shortTimeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const longDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
});

/** Format a date as "Jan 5, 2026". Accepts Date, ISO string, timestamp, null, or undefined. */
export function formatDate(value: Date | string | number | null | undefined): string {
  const d = toDate(value);
  return d ? shortDateFormatter.format(d) : "";
}

/** Format a date as "January 5, 2026" (long month). Accepts Date, ISO string, timestamp, null, or undefined. */
export function formatDateLong(value: Date | string | number | null | undefined): string {
  const d = toDate(value);
  return d ? longDateFormatter.format(d) : "";
}

/** Format a time as "10:30 AM". Accepts Date, ISO string, timestamp, null, or undefined. */
export function formatTime(value: Date | string | number | null | undefined): string {
  const d = toDate(value);
  return d ? shortTimeFormatter.format(d) : "";
}

/** Format as "Jan 5, 2026, 10:30 AM". Accepts Date, ISO string, timestamp, null, or undefined. */
export function formatDateTime(value: Date | string | number | null | undefined): string {
  const d = toDate(value);
  return d ? dateTimeFormatter.format(d) : "";
}

/** Returns a valid Date, or null for null/undefined/invalid input. Never returns the epoch. */
function toDate(value: Date | string | number | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const d = value instanceof Date ? value : new Date(value as string | number);
  if (isNaN(d.getTime())) return null;
  return d;
}
