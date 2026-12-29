import "server-only";

import { getLegalPage, readLegalPage } from "@/lib/legal/get-legal-page";
import { LEGAL_SLUGS, type LegalSlug } from "@/lib/legal/legal-pages";

export interface LegalDocument {
  slug: LegalSlug;
  version: number;
}

async function allPublished(
  read: (slug: string) => Promise<{ version: number } | null>,
): Promise<LegalDocument[] | null> {
  const documents = await Promise.all(
    LEGAL_SLUGS.map(async (slug) => {
      const page = await read(slug);
      return page && { slug, version: page.version };
    }),
  );
  const published = documents.filter((document) => document !== null);
  return published.length === LEGAL_SLUGS.length ? published : null;
}

export const versionsOf = (documents: LegalDocument[]): string =>
  documents.map(({ version }) => version).join(",");

export async function getShownVersions(): Promise<string | null> {
  const documents = await allPublished(getLegalPage);
  return documents && versionsOf(documents);
}

export const readCurrentDocuments = (): Promise<LegalDocument[] | null> =>
  allPublished(readLegalPage);
