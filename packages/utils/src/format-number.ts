const numberFormatter = new Intl.NumberFormat("en-US");

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

/** Format a number with comma thousands separator (e.g. 1,234). */
export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

/** Format a number as USD currency (e.g. $1,234.56). */
export function formatCurrency(value: number): string {
  return currencyFormatter.format(value);
}

/** Format as USD currency, showing "Free" for $0. */
export function formatPrice(value: number): string {
  if (value === 0) return "Free";
  return currencyFormatter.format(value);
}

const FILE_SIZE_UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

/** Format bytes as human-readable file size (e.g. "3.1 MB"). */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), FILE_SIZE_UNITS.length - 1);
  const size = bytes / Math.pow(1024, i);
  return `${size % 1 === 0 ? size : size.toFixed(1)} ${FILE_SIZE_UNITS[i]}`;
}
