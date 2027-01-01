import "server-only";

import { cache } from "react";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { connection } from "next/server";
import { createAnonServerClient } from "@/lib/supabase/anon";
import { failPage } from "@/lib/errors/fail-page";
import { serverCache } from "@/lib/server-cache";
import { parseReply } from "@repo/db/parse-reply";
import { publishedLegalPageSchema, toLegalPage, type LegalPage } from "@repo/hooks";
import { readForServerPage } from "@repo/hooks/server-read";

type PublishedLegalPage = LegalPage & { version: number };

export async function readLegalPage(slug: string) {
  const { data, error } = await readForServerPage(createAnonServerClient(), "get_legal_page", {
    p_slug: slug,
  });

  if (error) throw error;
  return data === null ? null : parseReply(publishedLegalPageSchema, data, "get_legal_page");
}

export const legalPagesCache = serverCache("legal-pages", (slug: string) =>
  readLegalPage(slug).catch((cause: unknown) => {
    throw failPage("legal.get_legal_page", cause);
  }),
);

async function leavePageForTheFirstVisit(): Promise<void> {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) await connection();
}

export const getLegalPage = cache(async (slug: string): Promise<PublishedLegalPage | null> => {
  const raw = await legalPagesCache.read(slug).catch(async (failure: unknown) => {
    await leavePageForTheFirstVisit();
    throw failure;
  });
  return raw && { ...toLegalPage(raw), version: raw.version };
});
