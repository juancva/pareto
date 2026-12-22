import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { connection } from "next/server";
import { createAnonServerClient } from "@/lib/supabase/anon";
import { failPage } from "@/lib/errors/fail-page";
import { toLegalPage } from "@repo/hooks";
import type { LegalPage, LegalPageRaw } from "@repo/hooks";

export const LEGAL_PAGES_TAG = "legal-pages";

const fetchLegalPage = unstable_cache(
  async (slug: string): Promise<LegalPageRaw | null> => {
    const supabase = createAnonServerClient();
    const { data, error } = await supabase.rpc("get_legal_page", { p_slug: slug });

    if (error) throw failPage("legal.get_legal_page", error);

    return (data as LegalPageRaw | null) ?? null;
  },
  ["legal-page"],
  { tags: [LEGAL_PAGES_TAG], revalidate: 300 },
);

async function leavePageForTheFirstVisit(): Promise<void> {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) await connection();
}

export const getLegalPage = cache(async (slug: string): Promise<LegalPage | null> => {
  const raw = await fetchLegalPage(slug).catch(async (failure: unknown) => {
    await leavePageForTheFirstVisit();
    throw failure;
  });
  return raw ? toLegalPage(raw) : null;
});
