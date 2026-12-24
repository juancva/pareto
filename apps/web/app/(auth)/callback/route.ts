import { createClient } from "@/lib/supabase/server";
import { logVisitorError } from "@/lib/logging/log-visitor-error";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { resolveDestination, getAppRoleClaim } from "@/lib/auth/resolve-destination";
import { canBeAuthCode } from "@/lib/auth/confirm-link";
import { completeSignup } from "@/lib/auth/complete-signup";
import { reportFailedExchange } from "@/lib/auth/report-failed-exchange";
import { recordOAuthConsent } from "@/lib/auth/record-oauth-consent";
import { SHOWN_TERMS_COOKIE } from "@/lib/auth/shown-terms-cookie";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

async function takeShownTerms(): Promise<string | undefined> {
  const cookieStore = await cookies();
  const shownVersions = cookieStore.get(SHOWN_TERMS_COOKIE.name)?.value;
  cookieStore.delete({ ...SHOWN_TERMS_COOKIE });
  return shownVersions;
}

const REASON_BY_PROVIDER_ERROR = new Map([
  ["access_denied", "access_denied"],
  ["server_error", "unavailable"],
  ["temporarily_unavailable", "unavailable"],
]);

function missingCodeReason(providerError: string | null, errorCode: string | null): string {
  if (errorCode === "signup_disabled") return errorCode;
  if (!providerError) return "invalid-params";
  return REASON_BY_PROVIDER_ERROR.get(providerError) ?? "oauth-failed";
}

export async function GET(request: NextRequest) {
  const versionsFromCookie = await takeShownTerms();
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const next = validateRedirectUrl(searchParams.get("next"), DEFAULT_AUTHENTICATED_ROUTE);

  if (!canBeAuthCode(code)) {
    const providerError = searchParams.get("error");
    void logVisitorError(request.headers, "auth/callback", "Missing OAuth code", {
      error: providerError?.slice(0, 50) ?? null,
    });
    redirect(`/error?reason=${missingCodeReason(providerError, searchParams.get("error_code"))}`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (!error) {
    await completeSignup({
      flags: searchParams,
      requestHeaders: request.headers,
      supabase,
      session: data.session,
      source: "auth/callback",
    });
    await recordOAuthConsent({ supabase, versionsFromCookie, requestHeaders: request.headers });
    const role = await getAppRoleClaim(supabase);
    redirect(await resolveDestination({ role, returnUrl: next, supabase }));
  }

  const failure = reportFailedExchange(request.headers, "auth/callback", error, {
    errorCode: error.code ?? "unknown",
  });
  redirect(`/error?reason=${failure === "refused" ? "oauth-failed" : failure}`);
}
