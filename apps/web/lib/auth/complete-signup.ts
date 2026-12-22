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
  supabase: ServerClient;
  session: Session | null;
  source: "auth/callback" | "auth/confirm";
}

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

  // WHY: redirect() ends the request and kills any fetch that is not awaited.
  if (searchParams.get("welcome") === "1" && session?.access_token) {
    const result = await triggerWelcomeEmail(session.access_token, origin);
    if (!result.ok) {
      void logError(source, "Welcome email trigger returned not-ok", {});
    }
  }
}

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
      void logError(
        source,
        "Failed to record consent post-confirmation",
        { documentType, errorCode: error.code ?? "unknown" },
        { alert: true },
      );
    }
  }
}
