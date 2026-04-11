/**
 * Validates and sanitizes notification deep-link routes.
 * Prevents open-redirect attacks via crafted metadata.route payloads.
 */

const SAFE_ROUTES = [
  "/(app)",
  "/(app)/account",
  "/(app)/admin",
  "/(app)/notifications",
] as const;

/**
 * Returns a safe in-app route from push notification data, or null if invalid.
 * Only allows routes that start with known app prefixes and blocks protocol-relative URLs.
 */
export function safeRouteFromPayload(
  data: Record<string, unknown> | undefined | null,
): string | null {
  if (!data || typeof data.route !== "string") return null;

  const route = data.route.trim();

  // Block protocol-relative URLs and external URLs
  if (!route.startsWith("/") || route.startsWith("//")) return null;

  // Block control chars (newlines, tabs, nulls) and unicode line/paragraph
  // separators + zero-width space that can smuggle intent past naive checks.
  if (/[\x00-\x1f\x7f\u2028\u2029\u200b]/.test(route)) return null;

  // Block path traversal (literal, percent-encoded, double-encoded).
  // Double-encoding catches payloads like "%252e%252e" that become "%2e%2e"
  // after a naive decode pass upstream.
  const lower = route.toLowerCase();
  if (
    route.includes("..") ||
    lower.includes("%2e%2e") ||
    lower.includes("%252e") ||
    lower.includes("%2f") ||
    lower.includes("%252f") ||
    lower.includes("%5c") ||
    lower.includes("%255c")
  ) {
    return null;
  }

  // Must match a known prefix (exact match or prefix + "/" to prevent
  // "/(app)/notifications-evil" from matching "/(app)/notifications")
  const isAllowed = SAFE_ROUTES.some(
    (prefix) => route === prefix || route.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`),
  );
  return isAllowed ? route : null;
}
