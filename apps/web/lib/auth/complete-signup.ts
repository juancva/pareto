import "server-only";

import type { Session } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { triggerWelcomeEmail } from "@repo/utils";
import { CONSENT_CONFIG } from "@/lib/auth/consent-config";
import { logError } from "@/lib/logging";
import { getClientIp } from "@/lib/security/client-ip";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

interface CompleteSignupParams {
  request: NextRequest;
  /** The client that established the session: it holds the session in memory. */
  supabase: ServerClient;
  session: Session | null;
  /** Log source of the calling route. */
  source: "auth/callback" | "auth/confirm";
}

/**
 * Finish a signup whose email was just confirmed. Call after the session is
 * verified and before redirecting.
 *
 * Driven by the flags the sign-up form puts on emailRedirectTo, because with
 * confirmation ON the form has no session of its own:
 *   - consent=1: record the accepted terms + privacy policy
 *   - welcome=1: send the welcome email (keeps it off returning-user logins)
 *
 * Best-effort: failures are logged and never block the user from reaching the app.
 */
export async function completeSignup({
  request,
  supabase,
  session,
  source,
}: CompleteSignupParams): Promise<void> {
  const { searchParams, origin } = new URL(request.url);

  if (searchParams.get("consent") === "1" && CONSENT_CONFIG.enabled) {
    await recordSignupConsent(request, supabase, source);
  }

  // Must be AWAITED: an un-awaited fetch is killed when redirect() sends the
  // response. The Route Handler is idempotent (has_welcome_email guard), so this
  // never double-sends even if the confirmation-OFF path also ran.
  if (searchParams.get("welcome") === "1" && session?.access_token) {
    const result = await triggerWelcomeEmail(session.access_token, origin);
    // triggerWelcomeEmail never throws, so an outage is invisible unless logged here.
    if (!result.ok) {
      void logError(source, "Welcome email trigger returned not-ok", {});
    }
  }
}

/**
 * Record terms + privacy consent for a just-confirmed signup, using the session
 * just established on this same client (in memory). Mirrors
 * recordConsent (lib/auth/server-actions) but runs here because the freshly-set
 * session cookie is not readable by a new client within this same request.
 * Best-effort: a failure is logged but never blocks the user from reaching the app.
 */
async function recordSignupConsent(
  request: NextRequest,
  supabase: ServerClient,
  source: CompleteSignupParams["source"],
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
      // SEC-1: alert: true escalates to observability so a missing GDPR consent
      // record is alertable, not just buried in the DB log. Best-effort: still
      // never blocks the user from reaching the app.
      void logError(
        source,
        "Failed to record consent post-confirmation",
        { documentType, errorCode: error.code ?? "unknown" },
        { alert: true },
      );
    }
  }
}
