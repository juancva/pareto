import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { connection } from "next/server";
import { createAnonServerClient } from "@/lib/supabase/anon";
import { failPage } from "@/lib/errors/fail-page";
import { parseReply } from "@repo/db/parse-reply";
import { publishedLegalPageSchema, readForServerPage, type LegalPage } from "@repo/hooks";

export const LEGAL_PAGES_TAG = "legal-pages";

type PublishedLegalPage = Pick<LegalPage, "slug" | "title" | "contentHtml" | "updatedAt"> & {
  version: number;
};

export async function readLegalPage(slug: string) {
  const { data, error } = await readForServerPage(createAnonServerClient(), "get_legal_page", {
    p_slug: slug,
  });

  if (error) throw failPage("legal.get_legal_page", error);
  if (data === null) return null;

  try {
    return parseReply(publishedLegalPageSchema, data, "get_legal_page");
  } catch (cause) {
    throw failPage("legal.get_legal_page", cause);
  }
}

const fetchLegalPage = unstable_cache(readLegalPage, ["legal-page-with-version"], {
  tags: [LEGAL_PAGES_TAG],
  revalidate: 300,
});

async function leavePageForTheFirstVisit(): Promise<void> {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) await connection();
}

export const getLegalPage = cache(async (slug: string): Promise<PublishedLegalPage | null> => {
  const raw = await fetchLegalPage(slug).catch(async (failure: unknown) => {
    await leavePageForTheFirstVisit();
    throw failure;
  });
  if (!raw) return null;
  return {
    slug: raw.slug,
    title: raw.title,
    contentHtml: raw.content_html,
    updatedAt: raw.updated_at,
    version: raw.version,
  };
});
