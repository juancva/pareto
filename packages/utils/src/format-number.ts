const DEFAULT_LOCALE = "en-US";
const DEFAULT_CURRENCY = "USD";

const numberFormatter = new Intl.NumberFormat(DEFAULT_LOCALE);

const defaultCurrencyFormatter = new Intl.NumberFormat(DEFAULT_LOCALE, {
  style: "currency",
  currency: DEFAULT_CURRENCY,
});

function getCurrencyFormatter(locale?: string, currency?: string): Intl.NumberFormat {
  if (!locale && !currency) return defaultCurrencyFormatter;
  return new Intl.NumberFormat(locale ?? DEFAULT_LOCALE, {
    style: "currency",
    currency: currency ?? DEFAULT_CURRENCY,
  });
}

/** Format a number with comma thousands separator (e.g. 1,234). */
export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

/** Format a number as currency. Defaults to USD/en-US; pass locale and currency to override. */
export function formatCurrency(value: number, locale?: string, currency?: string): string {
  return getCurrencyFormatter(locale, currency).format(value);
}

/** Format as currency, showing "Free" for $0. Defaults to USD/en-US; pass locale and currency to override. */
export function formatPrice(value: number, locale?: string, currency?: string): string {
  if (value === 0) return "Free";
  return getCurrencyFormatter(locale, currency).format(value);
}

const FILE_SIZE_UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

/** Format bytes as human-readable file size (e.g. "3.1 MB"). */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), FILE_SIZE_UNITS.length - 1);
  const size = bytes / Math.pow(1024, i);
  return `${size % 1 === 0 ? size : size.toFixed(1)} ${FILE_SIZE_UNITS[i]}`;
}
