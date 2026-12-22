import type { ConsentDocumentType } from "@repo/types/auth";
import { CONSENT_CONFIG } from "@/lib/auth/consent-config";

export interface LegalDocument {
  documentType: ConsentDocumentType;
  documentVersion: string;
}

export const currentDocuments = (): LegalDocument[] => [
  { documentType: "terms_of_service", documentVersion: CONSENT_CONFIG.termsVersion },
  { documentType: "privacy_policy", documentVersion: CONSENT_CONFIG.privacyVersion },
];

export const currentVersions = (): string =>
  currentDocuments()
    .map(({ documentVersion }) => documentVersion)
    .join(",");
