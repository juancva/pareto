import "server-only";

import type { LegalDocument } from "@/lib/legal/published-documents";
import { getClientIp } from "@/lib/security/client-ip";
import { createServiceClient } from "@/lib/supabase/service";

interface Acceptance {
  userId: string;
  documents: LegalDocument[];
  requestHeaders: Headers;
}

interface LostConsent {
  documentType: LegalDocument["documentType"];
  error: unknown;
}

async function writeConsent(
  userId: string,
  { documentType, documentVersion }: LegalDocument,
  requestHeaders: Headers,
): Promise<void> {
  const { error } = await createServiceClient().rpc("record_consent", {
    p_user_id: userId,
    p_document_type: documentType,
    p_document_version: documentVersion,
    p_ip_address: getClientIp(requestHeaders) ?? undefined,
    p_user_agent: (requestHeaders.get("user-agent") ?? "").slice(0, 512) || undefined,
  });
  if (error) throw error;
}

export async function writeConsents({
  userId,
  documents,
  requestHeaders,
}: Acceptance): Promise<LostConsent[]> {
  const lost: LostConsent[] = [];
  for (const document of documents) {
    await writeConsent(userId, document, requestHeaders).catch((error: unknown) =>
      lost.push({ documentType: document.documentType, error }),
    );
  }
  return lost;
}
