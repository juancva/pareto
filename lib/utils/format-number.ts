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
