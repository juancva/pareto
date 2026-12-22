import "server-only";

import type { Session } from "@supabase/supabase-js";
import { triggerWelcomeEmail } from "@repo/utils";
import { CONSENT_CONFIG } from "@/lib/auth/consent-config";
import { env } from "@/lib/env";
import { logError } from "@/lib/logging";
import { getClientIp } from "@/lib/security/client-ip";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

interface CompleteSignupParams {
  flags: URLSearchParams;
  requestHeaders: Headers;
  supabase: ServerClient;
  session: Session | null;
  source: "auth/callback" | "auth/confirm";
}

export async function completeSignup({
  flags,
  requestHeaders,
  supabase,
  session,
  source,
}: CompleteSignupParams): Promise<void> {
  if (flags.get("consent") === "1" && CONSENT_CONFIG.enabled) {
    await recordSignupConsent(requestHeaders, supabase, source);
  }

  if (flags.get("welcome") === "1" && session?.access_token) {
    const result = await triggerWelcomeEmail(
      session.access_token,
      new URL(env.NEXT_PUBLIC_SITE_URL).origin,
    );
    if (!result.ok) {
      void logError(source, "Welcome email trigger returned not-ok", {});
    }
  }
}

async function recordSignupConsent(
  requestHeaders: Headers,
  supabase: ServerClient,
  source: CompleteSignupParams["source"],
): Promise<void> {
  const ipAddress = getClientIp(requestHeaders) ?? undefined;
  const userAgent = (requestHeaders.get("user-agent") ?? "").slice(0, 512) || undefined;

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
      void logError(
        source,
        "Failed to record consent post-confirmation",
        { documentType, errorCode: error.code ?? "unknown" },
        { alert: true },
      );
    }
  }
}
