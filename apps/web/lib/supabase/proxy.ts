import type { JwtPayload } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { sessionCookieOptions } from "@repo/db";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@repo/types";
import { env } from "@/lib/env";

import { isPublicRoute, isApiRoute } from "@/lib/auth/routes";
import { isUnderAdmin } from "@/lib/routes";
import { DEFAULT_AUTHENTICATED_ROUTE, validateRedirectUrl } from "@/lib/auth/redirect";
import { homeOfRole } from "@/lib/auth/resolve-destination";

function redirectWithSession(
  url: URL,
  sessionResponse: NextResponse,
  noStoreHeaders: Record<string, string>,
): NextResponse {
  const response = NextResponse.redirect(url, { headers: noStoreHeaders });
  sessionResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
  return response;
}

function needsSession({ nextUrl }: NextRequest): boolean {
  return !isPublicRoute(nextUrl.pathname) && !isApiRoute(nextUrl.pathname);
}

function opensLogin({ method, nextUrl }: NextRequest): boolean {
  const refusedByAGuard = nextUrl.searchParams.has("reason");
  return method === "GET" && nextUrl.pathname === "/login" && !refusedByAGuard;
}

function destinationAfterLogin({ nextUrl }: NextRequest, role: unknown): URL {
  const pageAskedFor = validateRedirectUrl(nextUrl.searchParams.get("return-url"));
  return new URL(pageAskedFor ?? homeOfRole(role), nextUrl);
}

function openSession(request: NextRequest) {
  const noStoreHeaders: Record<string, string> = {};
  const session = { response: NextResponse.next({ request }), noStoreHeaders };

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: sessionCookieOptions,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          Object.assign(noStoreHeaders, headers);
          const alreadyWritten = session.response.cookies.getAll();
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          const response = NextResponse.next({ request });
          alreadyWritten.forEach((cookie) => response.cookies.set(cookie));
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(noStoreHeaders).forEach(([name, value]) =>
            response.headers.set(name, value),
          );
          session.response = response;
        },
      },
    },
  );
  return { supabase, session };
}

function loginThenBack({ nextUrl }: NextRequest): URL {
  const url = nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("return-url", nextUrl.pathname + nextUrl.search);
  return url;
}

function homeOutsideAdmin({ nextUrl }: NextRequest): URL {
  const url = nextUrl.clone();
  url.pathname = DEFAULT_AUTHENTICATED_ROUTE;
  url.search = "";
  return url;
}

function redirectFor(request: NextRequest, user: JwtPayload | undefined): URL | null {
  if (!user) return needsSession(request) ? loginThenBack(request) : null;
  const role: unknown = user.app_role;
  if (opensLogin(request)) return destinationAfterLogin(request, role);
  const isRefusedByAdmin = isUnderAdmin(request.nextUrl.pathname) && role && role !== "admin";
  return isRefusedByAdmin ? homeOutsideAdmin(request) : null;
}

export async function updateSession(request: NextRequest) {
  const { supabase, session } = openSession(request);
  // Code between createServerClient and getClaims can log users out at random.
  const { data } = await supabase.auth.getClaims();

  const destination = redirectFor(request, data?.claims);
  if (destination) {
    return redirectWithSession(destination, session.response, session.noStoreHeaders);
  }

  return session.response;
}
