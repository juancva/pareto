/**
 * Client-safe route allowlists and `isPublicRoute` predicate.
 *
 * SSoT for which pathnames bypass authentication. Lives in `lib/auth/` (not
 * `lib/supabase/`) because consumers include Client Components (sign-up,
 * login, oauth-buttons) that must NOT pull in server-only modules. The
 * Supabase proxy re-exports from here for the middleware/server path.
 *
 * IMPORTANT: keep this file free of cookie/server/logging imports. Any
 * transitive impure import will recreate the client/server boundary bug
 * that motivated this extraction (build failure: "importing a module that
 * depends on server-only" from Client Component chains).
 */
import { MARKETING_PUBLIC_PREFIXES } from "@/lib/marketing/site-config";

/**
 * Single-page auth and utility routes — exact-match only.
 * Each entry is a standalone page with NO public descendants.
 * If you need a route with public child routes, add it to PUBLIC_ROUTES instead.
 *
 * NEVER add a route here that currently has (or may later have) authenticated
 * child routes — exact-match is intentional: `/logout/confirm` is NOT public.
 * See rule: `.claude/rules/proxy-public-routes-no-descendants.md`.
 */
export const PUBLIC_AUTH_ROUTES: readonly string[] = [
  "/login",
  "/sign-up",
  "/forgot-password",
  "/update-password",
  "/sign-up-success",
  "/error",
  "/confirm",
  "/callback",
  "/logout",
];

/**
 * Public route prefixes — prefix-match. Adding a route here makes EVERY
 * descendant unauthenticated (e.g. `/docs` exposes `/docs/admin/secret`).
 * Only add prefixes whose child routes are intentionally public (marketing,
 * legal). Auth pages belong in PUBLIC_AUTH_ROUTES above.
 * Marketing prefixes are derived from `lib/marketing/site-config.ts`.
 */
export const PUBLIC_ROUTES: readonly string[] = ["/", "/legal", ...MARKETING_PUBLIC_PREFIXES];

export const PUBLIC_FILES: readonly string[] = [
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.json",
  "/llms.txt",
];

// Module-level Sets for O(1) exact-match lookups on every request.
// PUBLIC_ROUTES uses .some() (prefix iteration) — a Set cannot express prefix
// semantics, so it stays as an array. PUBLIC_FILES and PUBLIC_AUTH_ROUTES are
// exact-match only and are converted here.
const PUBLIC_FILES_SET = new Set(PUBLIC_FILES);
const PUBLIC_AUTH_ROUTES_SET = new Set(PUBLIC_AUTH_ROUTES);

/**
 * Returns true when the pathname should bypass authentication.
 *
 * Exact-match paths (PUBLIC_FILES, PUBLIC_AUTH_ROUTES) use Set.has() — O(1).
 * Prefix-match paths (PUBLIC_ROUTES) use Array.some() — O(n) but the array is
 * small and static so this is negligible. Never mix the two: exact-match in
 * PUBLIC_ROUTES would silently expose every descendant of that path.
 */
export function isPublicRoute(pathname: string): boolean {
  if (PUBLIC_FILES_SET.has(pathname)) return true;
  if (PUBLIC_AUTH_ROUTES_SET.has(pathname)) return true;
  return PUBLIC_ROUTES.some((route) =>
    route === "/" ? pathname === "/" : pathname === route || pathname.startsWith(`${route}/`),
  );
}

/**
 * Route Handlers under `/api/*` self-authenticate (cookie or `Authorization: Bearer`).
 * The proxy must NOT redirect them to `/login` because:
 *   - JSON clients receive HTML instead of a 401 envelope they can act on.
 *   - Mobile/external clients sending Bearer tokens have no session cookie, so the
 *     cookie-based getClaims() always returns null even when the JWT is valid.
 * Each handler returns its own 401/403.
 */
export function isApiRoute(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}
