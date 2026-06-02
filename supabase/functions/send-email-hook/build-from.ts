/**
 * Build the email "From" header for the send-email hook.
 *
 * RESEND_FROM_EMAIL may be either a bare address ("noreply@app.com") or already
 * carry a display name ('"Old Name" <noreply@app.com>'). We always want the
 * brand's current appName as the display name, so we strip any existing display
 * name down to the bare address and re-wrap it as "${appName} <address>".
 *
 * Pure function so the (slightly fiddly) address extraction is unit-tested.
 */

/**
 * Extract the bare email address from a "From"-style value.
 *   '"Name" <a@b.com>' -> "a@b.com"
 *   "Name <a@b.com>"   -> "a@b.com"
 *   "a@b.com"          -> "a@b.com"
 * Falls back to the trimmed input if no angle brackets are present.
 */
function extractAddress(fromEnv: string): string {
  const match = fromEnv.match(/<([^>]+)>/);
  if (match) {
    return match[1].trim();
  }
  return fromEnv.trim();
}

/**
 * Compose the final "From" header as "${appName} <address>".
 *
 * @param appName  Brand display name (from getBrand().appName).
 * @param fromEnv  RESEND_FROM_EMAIL value (bare address or "Name <address>").
 * @returns        e.g. `Pareto <noreply@app.com>`.
 * @throws         If no usable address can be extracted.
 */
export function buildFrom(appName: string, fromEnv: string): string {
  const address = extractAddress(fromEnv ?? "");
  if (!address || !address.includes("@")) {
    throw new Error("buildFrom: RESEND_FROM_EMAIL has no usable email address");
  }
  // appName should never be empty (getBrand falls back to "App"), but guard anyway.
  const name = appName && appName.trim() !== "" ? appName.trim() : "App";
  return `${name} <${address}>`;
}
