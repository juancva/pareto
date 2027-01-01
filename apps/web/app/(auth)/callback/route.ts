import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import { logVisitorError } from "@/lib/logging/log-visitor-error";
import { validateRedirectUrl } from "@/lib/auth/redirect";
import { resolveDestination } from "@/lib/auth/resolve-destination";
import { canBeAuthCode } from "@/lib/auth/confirm-link";
import { recordOAuthConsent } from "@/lib/auth/record-oauth-consent";
import { SHOWN_TERMS_COOKIE } from "@/lib/auth/shown-terms-cookie";
import { welcomeProviderAccount } from "@/lib/auth/welcome-provider-account";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";
import type { AuthError } from "@supabase/supabase-js";
import { errorDetail, toAppError } from "@repo/db/errors";
import { isOutage } from "../../../../../supabase/functions/_shared/is-outage.ts";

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

function logUnreadRole(error: unknown): void {
  const { message, providerCode } = errorDetail(error);
  void logError("auth/callback.destination", message, { providerCode });
}

function reportFailedExchange(requestHeaders: Headers, error: AuthError): string {
  const outage = isOutage(error);
  const context = { errorCode: error.code ?? "unknown" };
  void logVisitorError(requestHeaders, "auth/callback", error.message, context, { alert: outage });
  if (outage) return "unavailable";
  return toAppError(error).code === "rate_limited" ? "rate-limited" : "oauth-failed";
}

export async function GET(request: NextRequest) {
  const versionsFromCookie = await takeShownTerms();
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const next = validateRedirectUrl(searchParams.get("next"));

  if (!canBeAuthCode(code)) {
    const providerError = searchParams.get("error");
    const context = { error: providerError?.slice(0, 50) ?? null };
    void logVisitorError(request.headers, "auth/callback", "Missing OAuth code", context, {
      alert: false,
    });
    redirect(`/error?reason=${missingCodeReason(providerError, searchParams.get("error_code"))}`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (!error) {
    await welcomeProviderAccount(supabase, data.session);
    await recordOAuthConsent({ supabase, versionsFromCookie, requestHeaders: request.headers });
    redirect(await resolveDestination(supabase, next, logUnreadRole));
  }

  redirect(`/error?reason=${reportFailedExchange(request.headers, error)}`);
}
