const numberFormatter = new Intl.NumberFormat("en-US");

/** Format a number with comma thousands separator (e.g. 1,234). */
export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}
