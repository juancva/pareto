import "server-only";

import { errorDetail } from "@repo/db/errors";
import { readOAuthClaims } from "@/lib/auth/read-oauth-claims";
import { recordShownConsent, reportLostConsent } from "@/lib/auth/record-consent";
import type { LegalDocument } from "@/lib/legal/published-documents";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

interface OAuthArrival {
  supabase: ServerClient;
  versionsFromCookie: string | undefined;
  requestHeaders: Headers;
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
    const claims = await readOAuthClaims(supabase);
    if (!claims) return;
    const { data: actorId, error } = await supabase.rpc("get_my_actor_id");
    if (error) throw error;
    if (!actorId) return;
    await recordShownConsent({
      source: "auth/callback",
      shownVersions: versionsFromCookie,
      userId: actorId,
      requestHeaders,
      keepPending: (documents) => notAcceptedYet(supabase, documents),
    });
  } catch (error) {
    reportLostConsent(requestHeaders, "auth/callback", { error: errorDetail(error).message });
  }
}
