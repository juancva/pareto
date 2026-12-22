import "server-only";

import type { Session } from "@supabase/supabase-js";
import { triggerWelcomeEmail } from "@repo/utils";
import { CONSENT_CONFIG } from "@/lib/auth/consent-config";
import { isPublishedVersion, writeConsent } from "@/lib/auth/record-consent";
import { env } from "@/lib/env";
import { logError } from "@/lib/logging";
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
  session,
  source,
}: CompleteSignupParams): Promise<void> {
  const acceptedVersions = flags.get("consent");
  if (acceptedVersions && CONSENT_CONFIG.enabled) {
    await recordSignupConsent(acceptedVersions, session?.user.id, requestHeaders, source);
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
  acceptedVersions: string,
  userId: string | undefined,
  requestHeaders: Headers,
  source: CompleteSignupParams["source"],
): Promise<void> {
  const reportLostConsent = (context: Record<string, unknown>) =>
    void logError(source, "Failed to record consent post-confirmation", context, { alert: true });

  const [termsVersion = "", privacyVersion = "", ...extra] = acceptedVersions.split(",");
  const documents = [
    { documentType: "terms_of_service", documentVersion: termsVersion },
    { documentType: "privacy_policy", documentVersion: privacyVersion },
  ] as const;
  const arePublished = documents.every((document) =>
    isPublishedVersion(document.documentType, document.documentVersion),
  );
  if (!userId || !arePublished || extra.length > 0) {
    reportLostConsent({ hasSession: Boolean(userId), versions: acceptedVersions.slice(0, 50) });
    return;
  }

  for (const document of documents) {
    const { error } = await writeConsent({ userId, ...document }, requestHeaders).catch(
      (thrown: unknown) => ({ error: { message: String(thrown) } }),
    );
    if (error) {
      reportLostConsent({ documentType: document.documentType, error: error.message });
    }
  }
}
