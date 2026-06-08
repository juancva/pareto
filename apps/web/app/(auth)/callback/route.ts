import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import { reportError } from "@/lib/observability";
import { getClientIp } from "@/lib/security/client-ip";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { resolveDestination, getAppRoleClaim } from "@/lib/auth/resolve-destination";
import { CONSENT_CONFIG } from "@/lib/auth/consent-config";
import { triggerWelcomeEmail } from "@repo/utils";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  // consent=1 is set by the sign-up form's emailRedirectTo so we can record the
  // accepted terms here, after email confirmation establishes a session. With
  // confirmation ON the form has no session of its own to record it.
  const shouldRecordConsent = searchParams.get("consent") === "1";
  // welcome=1 is set by the sign-up form's emailRedirectTo to mark a signup
  // confirmation (vs an OAuth login that also lands here). Gating on it keeps the
  // welcome-email round-trip off every returning-user login.
  const shouldSendWelcome = searchParams.get("welcome") === "1";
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
    if (shouldRecordConsent && CONSENT_CONFIG.enabled) {
      await recordSignupConsent(request, supabase);
    }
    // Fire the welcome email for confirmation-ON signups. Must be AWAITED: an
    // un-awaited fetch is killed when redirect() sends the response. The Route
    // Handler is idempotent (has_welcome_email guard), so this never double-sends
    // even if the confirmation-OFF path also ran. triggerWelcomeEmail never throws.
    if (shouldSendWelcome && data.session?.access_token) {
      const result = await triggerWelcomeEmail(
        data.session.access_token,
        new URL(request.url).origin,
      );
      // Observability parity with recordSignupConsent below: a welcome-email
      // outage (Resend down, Route Handler 5xx) is otherwise invisible here
      // since triggerWelcomeEmail never throws (returns { ok: false }).
      if (!result.ok) {
        void logError("auth/callback", "Welcome email trigger returned not-ok", {});
      }
    }
    // ADR-0129: route OAuth logins by app_role too (was: always redirect(next)).
    // resolveDestination respects an explicit non-default `next`, and otherwise
    // resolves by the JWT claim (DB fallback when absent).
    const role = await getAppRoleClaim(supabase);
    redirect(await resolveDestination({ role, returnUrl: next, supabase }));
  }

  void logError("auth/callback", error.message, { errorCode: error.code ?? "unknown" });
  redirect("/error?reason=oauth-failed");
}

/**
 * Record terms + privacy consent for a just-confirmed signup, using the session
 * established by exchangeCodeForSession (same client, in-memory session). Mirrors
 * recordConsent (lib/auth/server-actions) but runs here because the freshly-set
 * session cookie is not readable by a new client within this same request.
 * Best-effort: a failure is logged but never blocks the user from reaching the app.
 */
async function recordSignupConsent(
  request: NextRequest,
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<void> {
  const ipAddress = getClientIp(request.headers) ?? undefined;
  const userAgent = (request.headers.get("user-agent") ?? "").slice(0, 512) || undefined;

  const documents: ReadonlyArray<readonly [string, string]> = [
    ["terms_of_service", CONSENT_CONFIG.termsVersion],
    ["privacy_policy", CONSENT_CONFIG.privacyVersion],
  ];

  for (const [documentType, documentVersion] of documents) {
    const { error } = await supabase.rpc("record_consent", {
      p_document_type: documentType,
      p_document_version: documentVersion,
      p_ip_address: ipAddress,
      p_user_agent: userAgent,
    });
    if (error) {
      void logError("auth/callback", "Failed to record consent post-confirmation", {
        documentType,
        errorCode: error.code ?? "unknown",
      });
      // SEC-1: escalate to observability so a missing GDPR consent record is
      // alertable, not just buried in the DB log. Best-effort: still never blocks
      // the user from reaching the app.
      reportError(new Error("Failed to record consent post-confirmation"), {
        context: "auth/callback",
        documentType,
        errorCode: error.code ?? "unknown",
      });
    }
  }
}
