import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { resolveDestination, getAppRoleClaim } from "@/lib/auth/resolve-destination";
import { completeSignup } from "@/lib/auth/complete-signup";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  // S1-S10: use DEFAULT_AUTHENTICATED_ROUTE constant (was hardcoded "/portal/dashboard",
  // inconsistent with /confirm which used "/"). Both now defer to app config.
  const next = validateRedirectUrl(searchParams.get("next"), DEFAULT_AUTHENTICATED_ROUTE);

  if (!code) {
    void logError("auth/callback", "Missing OAuth code", {});
    redirect("/error?reason=invalid-params");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (!error) {
    // OAuth logins also land here; completeSignup only acts on the signup flags.
    await completeSignup({ request, supabase, session: data.session, source: "auth/callback" });
    // ADR-0129: route OAuth logins by app_role too (was: always redirect(next)).
    // resolveDestination respects an explicit non-default `next`, and otherwise
    // resolves by the JWT claim (DB fallback when absent).
    const role = await getAppRoleClaim(supabase);
    redirect(await resolveDestination({ role, returnUrl: next, supabase }));
  }

  void logError("auth/callback", error.message, { errorCode: error.code ?? "unknown" });
  redirect("/error?reason=oauth-failed");
}
