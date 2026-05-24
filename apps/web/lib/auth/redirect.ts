import { appConfig } from "@/lib/config/app";
import { PUBLIC_AUTH_ROUTES } from "@/lib/supabase/proxy";

export const DEFAULT_AUTHENTICATED_ROUTE = appConfig.defaultAuthenticatedRoute;

// Routes excluded from AUTH_LOOP_ROUTES: these are terminal or error-state pages
// that do not prompt for re-login, so landing on them as a return-url destination
// is safe and expected.
//   /update-password  - post-OTP password change page (navigated TO from email link)
//   /sign-up-success  - terminal confirmation page (no further auth action)
//   /error            - error display page (no auth loop risk)
//   /logout           - actively clearing session; using as return-url makes no sense
const NON_LOOP_AUTH_ROUTES = new Set([
  "/update-password",
  "/sign-up-success",
  "/error",
  "/logout",
]);

// Derived from PUBLIC_AUTH_ROUTES minus terminal/error-state pages.
// If a new auth route is added to PUBLIC_AUTH_ROUTES and it IS a re-login candidate
// (i.e. it prompts for credentials), it will be automatically included here.
// If it is terminal or error-state, add it to NON_LOOP_AUTH_ROUTES above.
const AUTH_LOOP_ROUTES = PUBLIC_AUTH_ROUTES.filter((r) => !NON_LOOP_AUTH_ROUTES.has(r));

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

  // S1-S12: reject auth-flow routes that would cause redirect loops.
  // These routes are re-login candidates; using them as return-url values
  // creates infinite loops or confuses the auth state machine.
  if (
    AUTH_LOOP_ROUTES.some((r) => url === r || url.startsWith(`${r}?`) || url.startsWith(`${r}/`))
  ) {
    return safeFallback;
  }

  return url;
}
