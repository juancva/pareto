import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { logError } from "@/lib/logging";

// Route allowlists + predicates live in lib/auth/routes.ts (client-safe).
// They are re-exported here for back-compat with existing import paths.
// Importing them from THIS file (which pulls in server-only via @/lib/logging)
// would re-introduce the client/server boundary bug fixed by the extraction.
export {
  PUBLIC_AUTH_ROUTES,
  PUBLIC_ROUTES,
  PUBLIC_FILES,
  isPublicRoute,
  isApiRoute,
} from "@/lib/auth/routes";
import { isPublicRoute, isApiRoute } from "@/lib/auth/routes";
import { isUnderAdmin } from "@/lib/routes";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";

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

  // Edge-gate /admin/* via the app_role JWT claim (ADR-0129). This is a
  // fast-path UX optimization, NOT the security boundary: requireRole("admin")
  // in app/(app)/admin/layout.tsx plus RLS remain the correctness floor. Per
  // ADR-0032 the proxy stays JWT-only — no DB round-trip here. Fail-safe: an
  // absent or unknown claim (a fork without the hook enabled, or a stale token)
  // is treated as NON-admin, so it bounces here and the server guard catches
  // the rest. The claim never grants access it could not already prove server-side.
  if (
    user &&
    isUnderAdmin(request.nextUrl.pathname) &&
    (user as { app_role?: string }).app_role !== "admin"
  ) {
    const url = request.nextUrl.clone();
    url.pathname = DEFAULT_AUTHENTICATED_ROUTE;
    url.search = "";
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
