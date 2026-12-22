import "server-only";

import type { LegalDocument } from "@/lib/auth/current-versions";
import { getClientIp } from "@/lib/security/client-ip";
import { createServiceClient } from "@/lib/supabase/service";

interface AcceptedDocument extends LegalDocument {
  userId: string;
}

export async function writeConsent(
  { userId, documentType, documentVersion }: AcceptedDocument,
  requestHeaders: Headers,
): Promise<{ error: { message: string } | null }> {
  return createServiceClient().rpc("record_consent", {
    p_user_id: userId,
    p_document_type: documentType,
    p_document_version: documentVersion,
    p_ip_address: getClientIp(requestHeaders) ?? undefined,
    p_user_agent: (requestHeaders.get("user-agent") ?? "").slice(0, 512) || undefined,
  });
}
