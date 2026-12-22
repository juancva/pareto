const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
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

export function formatDate(value: Date | string | number | null | undefined): string {
  const d = toDate(value);
  return d ? shortDateFormatter.format(d) : "";
}

export function formatDateLong(value: Date | string | number | null | undefined): string {
  const d = toDate(value);
  return d ? longDateFormatter.format(d) : "";
}

export function formatDateTime(value: Date | string | number | null | undefined): string {
  const d = toDate(value);
  return d ? dateTimeFormatter.format(d) : "";
}

function toDate(value: Date | string | number | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const d = value instanceof Date ? value : new Date(value as string | number);
  if (isNaN(d.getTime())) return null;
  return d;
}
