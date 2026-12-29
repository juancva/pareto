import type { JwtPayload } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { sessionCookieOptions } from "@repo/db";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@repo/types";
import { env } from "@/lib/env";
import { isOutage } from "../../../../supabase/functions/_shared/is-outage.ts";

import { isPublicRoute, isApiRoute, REQUESTED_PAGE_HEADER } from "@/lib/auth/routes";
import { validateRedirectUrl } from "@/lib/auth/redirect";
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

function pageOf({ nextUrl }: NextRequest): string {
  return nextUrl.pathname + nextUrl.search;
}

function loginThenBack(request: NextRequest): URL {
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("return-url", pageOf(request));
  return url;
}

function redirectFor(request: NextRequest, user: JwtPayload | undefined): URL | null {
  if (!user) return needsSession(request) ? loginThenBack(request) : null;
  return opensLogin(request) ? destinationAfterLogin(request, user.app_role) : null;
}

export async function updateSession(request: NextRequest) {
  request.headers.set(REQUESTED_PAGE_HEADER, pageOf(request));
  const { supabase, session } = openSession(request);
  // Code between createServerClient and getClaims can log users out at random.
  const { data, error } = await supabase.auth.getClaims();
  if (error && isOutage(error)) return session.response;

  const destination = redirectFor(request, data?.claims);
  if (destination) {
    return redirectWithSession(destination, session.response, session.noStoreHeaders);
  }

  return session.response;
}
