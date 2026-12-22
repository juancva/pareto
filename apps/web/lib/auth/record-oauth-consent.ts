import "server-only";

import { errorDetail } from "@repo/db/errors";
import { writeConsents } from "@/lib/auth/record-consent";
import {
  readCurrentDocuments,
  versionsOf,
  type LegalDocument,
} from "@/lib/legal/published-documents";
import { logError } from "@/lib/logging";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

interface OAuthArrival {
  supabase: ServerClient;
  versionsFromCookie: string | undefined;
  requestHeaders: Headers;
}

const reportLostConsent = (context: Record<string, unknown>) =>
  void logError("auth/callback", "Failed to record the consent of an OAuth sign-in", context, {
    alert: true,
  });

async function readOAuthUserId(supabase: ServerClient): Promise<string | null> {
  const { data, error } = await supabase.auth.getClaims();
  if (error) throw error;
  const cameFromProvider = data?.claims.amr?.some(
    (entry) => (typeof entry === "string" ? entry : entry.method) === "oauth",
  );
  return data && cameFromProvider ? data.claims.sub : null;
}

async function notAcceptedYet(
  supabase: ServerClient,
  documents: LegalDocument[],
): Promise<LegalDocument[]> {
  const pending: LegalDocument[] = [];
  for (const document of documents) {
    const { data: isAccepted, error } = await supabase.rpc("check_user_consent", {
      p_document_type: document.documentType,
      p_document_version: document.documentVersion,
    });
    if (error) throw error;
    if (!isAccepted) pending.push(document);
  }
  return pending;
}

export async function recordOAuthConsent({
  supabase,
  versionsFromCookie,
  requestHeaders,
}: OAuthArrival): Promise<void> {
  try {
    const userId = await readOAuthUserId(supabase);
    if (!userId) return;

    const current = await readCurrentDocuments();
    if (!current) return;

    const documents = await notAcceptedYet(supabase, current);
    if (documents.length === 0) return;

    if (versionsFromCookie !== versionsOf(current)) {
      reportLostConsent({ versions: versionsFromCookie?.slice(0, 50) ?? "no cookie" });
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
