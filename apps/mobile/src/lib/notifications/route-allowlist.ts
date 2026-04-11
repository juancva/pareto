/**
 * Validates and sanitizes notification deep-link routes.
 * Prevents open-redirect attacks via crafted metadata.route payloads.
 */

const SAFE_ROUTES = [
  "/(app)",
  "/(app)/account",
  "/(app)/admin/",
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

  // Block control chars (newlines, tabs, nulls)
  if (/[\x00-\x1f\x7f]/.test(route)) return null;

  // Block path traversal (literal and percent-encoded)
  const lower = route.toLowerCase();
  if (
    route.includes("..") ||
    lower.includes("%2e%2e") ||
    lower.includes("%2f") ||
    lower.includes("%5c")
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
