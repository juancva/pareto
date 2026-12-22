import "server-only";

import type { Session } from "@supabase/supabase-js";
import { errorDetail } from "@repo/db/errors";
import { writeConsents } from "@/lib/auth/record-consent";
import { requestWelcomeEmail } from "@/lib/auth/request-welcome-email";
import { readCurrentDocuments, versionsOf } from "@/lib/legal/published-documents";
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
  supabase,
  session,
  source,
}: CompleteSignupParams): Promise<void> {
  const acceptedVersions = flags.get("consent");
  if (acceptedVersions) {
    await recordSignupConsent(acceptedVersions, session?.user.id, requestHeaders, source);
  }

  if (flags.get("welcome") === "1" && session?.access_token) {
    const { error } = await requestWelcomeEmail(supabase);
    if (error) {
      void logError(
        source,
        "The welcome email was not sent",
        { error: error.message },
        { alert: true },
      );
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

  try {
    const documents = await readCurrentDocuments();
    if (!documents) return;

    const sawCurrentTerms = source === "auth/confirm" && acceptedVersions === versionsOf(documents);
    if (!sawCurrentTerms || !userId) {
      reportLostConsent({ hasSession: Boolean(userId), versions: acceptedVersions.slice(0, 50) });
      return;
    }

    for (const lost of await writeConsents({ userId, documents, requestHeaders })) {
      reportLostConsent({
        documentType: lost.documentType,
        error: errorDetail(lost.error).message,
      });
    }
  } catch (error) {
    reportLostConsent({ error: errorDetail(error).message });
  }
}
