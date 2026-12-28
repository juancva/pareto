import "server-only";

import type { ConsentDocumentType } from "@repo/types/auth";
import { getLegalPage, readLegalPage } from "@/lib/legal/get-legal-page";
import { LEGAL_PAGES, LEGAL_SLUGS } from "@/lib/legal/legal-pages";

export interface LegalDocument {
  documentType: ConsentDocumentType;
  documentVersion: string;
}

async function allPublished(
  read: (slug: string) => Promise<{ version: number } | null>,
): Promise<LegalDocument[] | null> {
  const documents = await Promise.all(
    LEGAL_SLUGS.map(async (slug) => {
      const page = await read(slug);
      const { documentType } = LEGAL_PAGES[slug];
      return page && { documentType, documentVersion: String(page.version) };
    }),
  );
  const published = documents.filter((document) => document !== null);
  return published.length === LEGAL_SLUGS.length ? published : null;
}

export const versionsOf = (documents: LegalDocument[]): string =>
  documents.map(({ documentVersion }) => documentVersion).join(",");

export async function getShownVersions(): Promise<string | null> {
  const documents = await allPublished(getLegalPage);
  return documents && versionsOf(documents);
}

export const readCurrentDocuments = (): Promise<LegalDocument[] | null> =>
  allPublished(readLegalPage);
