import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { logError } from "@/lib/logging";

export { PUBLIC_ROUTES, PUBLIC_FILES, isPublicRoute, isApiRoute } from "@/lib/auth/routes";
import { isPublicRoute, isApiRoute } from "@/lib/auth/routes";
import { isUnderAdmin } from "@/lib/routes";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";

function redirectWithSession(url: URL, sessionResponse: NextResponse): NextResponse {
  const response = NextResponse.redirect(url);
  sessionResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
  return response;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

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

  // Code between createServerClient and getClaims can log users out at random.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  if (!user && !isPublicRoute(request.nextUrl.pathname) && !isApiRoute(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    const returnPath = request.nextUrl.pathname + request.nextUrl.search;
    url.searchParams.set("return-url", returnPath);
    return redirectWithSession(url, supabaseResponse);
  }

  const roleClaim = (user as { app_role?: string } | undefined)?.app_role;
  if (isUnderAdmin(request.nextUrl.pathname) && roleClaim && roleClaim !== "admin") {
    const url = request.nextUrl.clone();
    url.pathname = DEFAULT_AUTHENTICATED_ROUTE;
    url.search = "";
    return redirectWithSession(url, supabaseResponse);
  }

  if (user && !isApiRoute(request.nextUrl.pathname) && !isPublicRoute(request.nextUrl.pathname)) {
    void supabase.rpc("touch_user_activity").then(({ error }) => {
      if (error) {
        void logError("touch_user_activity", error.message, {
          path: request.nextUrl.pathname,
          code: (error as { code?: string }).code ?? null,
        });
      }
    });
  }

  return supabaseResponse;
}
