import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createAnonServerClient } from "@/lib/supabase/anon";
import { logError } from "@/lib/logging";
import { toLegalPage } from "@repo/hooks";
import type { LegalPage, LegalPageRaw } from "@repo/hooks";

export const LEGAL_PAGES_TAG = "legal-pages";

// unstable_cache includes the slug argument in the cache key, so terms and
// privacy get independent entries under the shared tag.
const fetchLegalPage = unstable_cache(
  async (slug: string): Promise<LegalPageRaw | null> => {
    // Anon client: the cache scope cannot touch cookies (rule
    // no-cookies-in-cache-scope) and get_legal_page is anon-callable -- the
    // route is public, published content only.
    const supabase = createAnonServerClient();
    // entity-hook-ssot: bypass -- anon RSC cache helper (no QueryClient); mobile uses useLegalPages().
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

/**
 * Returns a published legal page (anon-safe), cached server-side.
 * Cache invalidates via `updateTag(LEGAL_PAGES_TAG)` after admin upserts
 * (hard expire; NOT SWR `revalidateTag`, see ADR-0132), and the legal layout's
 * RealtimeRefreshListener pushes the change live to already-open tabs
 * (Mechanism B "Live Refresh").
 *
 * React.cache() deduplicates calls within the same RSC request;
 * unstable_cache() handles cross-request caching (5-minute TTL).
 * Mirror of `lib/settings/get-public-app-settings.ts`.
 */
export const getLegalPage = cache(async (slug: string): Promise<LegalPage | null> => {
  const raw = await fetchLegalPage(slug);
  return raw ? toLegalPage(raw) : null;
});
