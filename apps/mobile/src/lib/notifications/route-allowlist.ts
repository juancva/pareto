/**
 * Validates and sanitizes notification deep-link routes.
 * Prevents open-redirect attacks via crafted metadata.route payloads.
 */

const SAFE_PREFIXES = [
  "/(app)/portal/",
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

  // Must match a known prefix
  const isAllowed = SAFE_PREFIXES.some((prefix) => route.startsWith(prefix));
  return isAllowed ? route : null;
}
