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

/** Format a date as "Jan 5, 2026". Accepts Date, ISO string, or timestamp. */
export function formatDate(value: Date | string | number): string {
  return shortDateFormatter.format(toDate(value));
}

/** Format a date as "January 5, 2026" (long month). Accepts Date, ISO string, or timestamp. */
export function formatDateLong(value: Date | string | number): string {
  return longDateFormatter.format(toDate(value));
}

/** Format a time as "10:30 AM". Accepts Date, ISO string, or timestamp. */
export function formatTime(value: Date | string | number): string {
  return shortTimeFormatter.format(toDate(value));
}

/** Format as "Jan 5, 2026, 10:30 AM". Accepts Date, ISO string, or timestamp. */
export function formatDateTime(value: Date | string | number): string {
  return dateTimeFormatter.format(toDate(value));
}

function toDate(value: Date | string | number): Date {
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return new Date(0);
  return d;
}
