import "server-only";

import type { ConsentDocumentType } from "@repo/types/auth";
import { CONSENT_CONFIG } from "@/lib/auth/consent-config";
import { env } from "@/lib/env";
import { getClientIp } from "@/lib/security/client-ip";
import { createServiceClient } from "@/lib/supabase/service";

function splitVersions(list: string | undefined): string[] {
  return (list ?? "").split(",").map((version) => version.trim());
}

const PUBLISHED_VERSIONS: Record<ConsentDocumentType, ReadonlySet<string>> = {
  terms_of_service: new Set([
    CONSENT_CONFIG.termsVersion,
    ...splitVersions(env.PREVIOUS_TERMS_VERSIONS),
  ]),
  privacy_policy: new Set([
    CONSENT_CONFIG.privacyVersion,
    ...splitVersions(env.PREVIOUS_PRIVACY_VERSIONS),
  ]),
};

export function isPublishedVersion(documentType: ConsentDocumentType, version: string): boolean {
  return version !== "" && PUBLISHED_VERSIONS[documentType].has(version);
}

interface PublishedDocument {
  documentType: ConsentDocumentType;
  documentVersion: string;
}

export function readPublishedDocuments(consent: string | null): PublishedDocument[] | null {
  const [termsVersion = "", privacyVersion = "", ...extra] = (consent ?? "").split(",");
  const documents: PublishedDocument[] = [
    { documentType: "terms_of_service", documentVersion: termsVersion },
    { documentType: "privacy_policy", documentVersion: privacyVersion },
  ];
  const arePublished = documents.every((document) =>
    isPublishedVersion(document.documentType, document.documentVersion),
  );
  return arePublished && extra.length === 0 ? documents : null;
}

interface AcceptedDocument extends PublishedDocument {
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
