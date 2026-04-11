/**
 * Validates and sanitizes notification deep-link routes.
 * Prevents open-redirect attacks via crafted metadata.route payloads.
 */

// SECURITY: do NOT include "/(app)/admin" here. A push payload is untrusted
// input; allowing it would let any notification deep-link a non-admin user to
// admin routes. Admin users still reach admin via the sidebar, not push.
const SAFE_ROUTES = [
  "/(app)",
  "/(app)/account",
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
  if (!route) return null;

  // Block protocol-relative URLs and external URLs
  if (!route.startsWith("/") || route.startsWith("//")) return null;

  // Reject any route carrying a query or fragment. The allowlist only
  // authorizes clean paths; query params could be used to smuggle redirect
  // hints or tracking payloads past a downstream router.
  if (route.includes("?") || route.includes("#")) return null;

  // Block literal backslash: on Android, some URL parsers treat \ as /,
  // which could bypass prefix checks. Encoded variants (%5c, %255c) are
  // caught below in the path-traversal section.
  if (route.includes("\\")) return null;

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

  // Must match a known prefix exactly, or as a prefix followed by "/"
  // (prevents "/(app)/notifications-evil" from matching "/(app)/notifications").
  // SAFE_ROUTES never have a trailing slash, so the check is simple.
  const isAllowed = SAFE_ROUTES.some(
    (prefix) => route === prefix || route.startsWith(`${prefix}/`),
  );
  return isAllowed ? route : null;
}
