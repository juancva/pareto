import "server-only";

import type { ConsentDocumentType } from "@repo/types/auth";
import { getLegalPage, readLegalPage } from "@/lib/legal/get-legal-page";

export interface LegalDocument {
  documentType: ConsentDocumentType;
  documentVersion: string;
}

const REQUIRED_PAGES: { documentType: ConsentDocumentType; slug: string }[] = [
  { documentType: "terms_of_service", slug: "terms" },
  { documentType: "privacy_policy", slug: "privacy" },
];

async function allPublished(
  read: (slug: string) => Promise<{ version: number } | null>,
): Promise<LegalDocument[] | null> {
  const documents = await Promise.all(
    REQUIRED_PAGES.map(async ({ documentType, slug }) => {
      const page = await read(slug);
      return page && { documentType, documentVersion: String(page.version) };
    }),
  );
  const published = documents.filter((document) => document !== null);
  return published.length === REQUIRED_PAGES.length ? published : null;
}

export const versionsOf = (documents: LegalDocument[]): string =>
  documents.map(({ documentVersion }) => documentVersion).join(",");

export async function getShownVersions(): Promise<string | null> {
  const documents = await allPublished(getLegalPage);
  return documents && versionsOf(documents);
}

export const readCurrentDocuments = (): Promise<LegalDocument[] | null> =>
  allPublished(readLegalPage);
