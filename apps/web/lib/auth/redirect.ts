import { appConfig } from "@/lib/config/app";

export const DEFAULT_AUTHENTICATED_ROUTE = appConfig.defaultAuthenticatedRoute;

/** Validates a redirect URL is a safe relative path (no open redirect). */
export function validateRedirectUrl(url: string | null, fallback?: string): string {
  const safeFallback = fallback ?? DEFAULT_AUTHENTICATED_ROUTE;

  if (!url) return safeFallback;

  // Must start with / but not //
  if (!url.startsWith("/") || url.startsWith("//")) return safeFallback;

  // Reject backslash (path traversal)
  if (url.includes("\\")) return safeFallback;

  // Reject newline/carriage-return injection
  if (/[\n\r]|%0[aAdD]/i.test(url)) return safeFallback;

  // S1-S07: reject ASCII control chars (tab, NUL, DEL, etc.)

  if (/[\x00-\x1F\x7F]/.test(url)) return safeFallback;

  // Use URL parser to catch encoding tricks (%2F%2F, etc.)
  try {
    const parsed = new URL(url, "http://n");
    if (parsed.host !== "n") return safeFallback;
  } catch {
    return safeFallback;
  }

  // S1-S12: reject auth-flow routes that would cause redirect loops
  // These routes are terminal (they redirect internally); using them as
  // return-url values creates infinite loops or confuses the auth state machine.
  const AUTH_LOOP_ROUTES = ["/login", "/sign-up", "/forgot-password", "/callback", "/confirm"];
  if (
    AUTH_LOOP_ROUTES.some((r) => url === r || url.startsWith(`${r}?`) || url.startsWith(`${r}/`))
  ) {
    return safeFallback;
  }

  return url;
}
