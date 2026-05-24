import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { logError } from "@/lib/logging";
import { MARKETING_PUBLIC_PREFIXES } from "@/lib/marketing/site-config";

/**
 * Single-page auth and utility routes — exact-match only.
 * Each entry is a standalone page with NO public descendants.
 * If you need a route with public child routes, add it to PUBLIC_ROUTES instead.
 *
 * NEVER add a route here that currently has (or may later have) authenticated
 * child routes — exact-match is intentional: `/logout/confirm` is NOT public.
 * See rule: `.claude/rules/proxy-public-routes-no-descendants.md` (slice 8 ADR).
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

export const PUBLIC_FILES: readonly string[] = ["/robots.txt", "/sitemap.xml", "/manifest.json"];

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
 * Each handler returns its own 401/403 (`/api/ai/chat` rejects via supabase.auth.getUser()).
 */
export function isApiRoute(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  // With Fluid compute, don't put this client in a global environment
  // variable. Always create a new one on each request.
  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Do not run code between createServerClient and
  // supabase.auth.getClaims(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.

  // IMPORTANT: If you remove getClaims() and you use server-side rendering
  // with the Supabase client, your users may be randomly logged out.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  if (!user && !isPublicRoute(request.nextUrl.pathname) && !isApiRoute(request.nextUrl.pathname)) {
    // No session — redirect to login, preserving the intended destination so
    // the login page can redirect back after successful authentication.
    // API routes are excluded so JSON/Bearer clients receive the handler's 401
    // instead of an HTML redirect (see isApiRoute() doc comment).
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    const returnPath = request.nextUrl.pathname + request.nextUrl.search;
    url.searchParams.set("return-url", returnPath);
    return NextResponse.redirect(url);
  }

  // Last-active tracking: authenticated, non-API, non-public requests bump
  // user_activity.last_active_at. The RPC self-throttles to one UPDATE per
  // minute via ON CONFLICT WHERE, so calling on every request is cheap.
  // Fire-and-forget: never await, never let a failure break the response.
  // Invariant: any new top-level route prefix that should NOT count as
  // user-facing activity (e.g., a future internal poller) MUST be added to
  // PUBLIC_ROUTES or PUBLIC_FILES, or the isApiRoute() prefix, before
  // mounting under (app).
  if (user && !isApiRoute(request.nextUrl.pathname) && !isPublicRoute(request.nextUrl.pathname)) {
    void supabase.rpc("touch_user_activity").then(({ error }) => {
      if (error) {
        // Route through structured logging (system_logs) instead of
        // console.warn so a sustained regression is detectable in
        // production; the user-facing silence is preserved (no throw).
        void logError("touch_user_activity", error.message, {
          path: request.nextUrl.pathname,
          code: (error as { code?: string }).code ?? null,
        });
      }
    });
  }

  // IMPORTANT: You *must* return the supabaseResponse object as it is.
  // If you're creating a new response object with NextResponse.next() make sure to:
  // 1. Pass the request in it, like so:
  //    const myNewResponse = NextResponse.next({ request })
  // 2. Copy over the cookies, like so:
  //    myNewResponse.cookies.setAll(supabaseResponse.cookies.getAll())
  // 3. Change the myNewResponse object to fit your needs, but avoid changing
  //    the cookies!
  // 4. Finally:
  //    return myNewResponse
  // If this is not done, you may be causing the browser and server to go out
  // of sync and terminate the user's session prematurely!

  return supabaseResponse;
}
