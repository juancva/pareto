import { createClient } from "@/lib/supabase/server";
import { identifyUser, trackEvent, reportError } from "@/lib/observability";
import { NextResponse, type NextRequest } from "next/server";

function getSafeRedirect(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/protected";
  }
  return next;
}

/** Handles the OAuth callback — exchanges the authorization code for a session. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const redirectPath = getSafeRedirect(searchParams.get("next"));

  if (!code) {
    return NextResponse.redirect(`${origin}/auth/error?error=missing_code`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    reportError(error, { context: "oauth_callback" });
    return NextResponse.redirect(`${origin}/auth/error?error=auth_failed`);
  }

  const user = data.user;
  identifyUser(user.id, { ...(user.email ? { email: user.email } : {}) });
  trackEvent("oauth_login_success", {
    distinctId: user.id,
    provider: user.app_metadata?.provider,
  });

  return NextResponse.redirect(`${origin}${redirectPath}`);
}
