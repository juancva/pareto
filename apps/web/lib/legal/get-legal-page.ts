import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createAnonServerClient } from "@/lib/supabase/anon";
import { logError } from "@/lib/logging";
import { toLegalPage } from "@repo/hooks";
import type { LegalPage, LegalPageRaw } from "@repo/hooks";

export const LEGAL_PAGES_TAG = "legal-pages";

const fetchLegalPage = unstable_cache(
  async (slug: string): Promise<LegalPageRaw | null> => {
    const supabase = createAnonServerClient();
    const { data, error } = await supabase.rpc("get_legal_page", { p_slug: slug });

    if (error) {
      await logError("legal.get_legal_page", error.message, { code: error.code });
      return null;
    }

    return (data as LegalPageRaw | null) ?? null;
  },
  ["legal-page"],
  { tags: [LEGAL_PAGES_TAG], revalidate: 300 },
);

export const getLegalPage = cache(async (slug: string): Promise<LegalPage | null> => {
  const raw = await fetchLegalPage(slug);
  return raw ? toLegalPage(raw) : null;
});
