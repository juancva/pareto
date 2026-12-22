import "server-only";

import { errorDetail } from "@repo/db/errors";
import { recordShownConsent, reportLostConsent } from "@/lib/auth/record-consent";
import type { LegalDocument } from "@/lib/legal/published-documents";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

interface OAuthArrival {
  supabase: ServerClient;
  versionsFromCookie: string | undefined;
  requestHeaders: Headers;
}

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
    await recordShownConsent({
      source: "auth/callback",
      shownVersions: versionsFromCookie,
      userId,
      requestHeaders,
      keepPending: (documents) => notAcceptedYet(supabase, documents),
    });
  } catch (error) {
    reportLostConsent("auth/callback", { error: errorDetail(error).message });
  }
}
