import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { MARKETING_PUBLIC_PREFIXES } from "@/lib/marketing/site-config";

/**
 * Public route prefixes. `isPublicRoute` uses prefix-match, so adding a route
 * here makes EVERY descendant unauthenticated (e.g. `/docs` exposes
 * `/docs/admin/secret`). When adding a new prefix, verify no future
 * authenticated route can collide. Marketing prefixes are derived from
 * `lib/marketing/site-config.ts` to keep both files in lockstep.
 */
export const PUBLIC_ROUTES: readonly string[] = [
  "/",
  "/login",
  "/sign-up",
  "/forgot-password",
  "/update-password",
  "/sign-up-success",
  "/error",
  "/confirm",
  "/callback",
  "/logout",
  "/legal",
  ...MARKETING_PUBLIC_PREFIXES,
];

export const PUBLIC_FILES: readonly string[] = ["/robots.txt", "/sitemap.xml", "/manifest.json"];

export function isPublicRoute(pathname: string): boolean {
  if (PUBLIC_FILES.includes(pathname)) return true;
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
  // user_activity.last_active_at. The RPC self-throttles to one UPDATE per 5
  // minutes via ON CONFLICT WHERE, so calling on every request is cheap.
  // Fire-and-forget: never await, never let a failure break the response.
  if (user && !isApiRoute(request.nextUrl.pathname) && !isPublicRoute(request.nextUrl.pathname)) {
    void supabase.rpc("touch_user_activity").then(({ error }) => {
      if (error) {
        // Silent: don't surface to the user, don't break navigation.
        console.warn("[proxy] touch_user_activity failed", error.message);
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
