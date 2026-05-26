/**
 * Legal entity: raw types, DTO, mapper, and queryOptions factory.
 *
 * NO "use client" directive — this module is imported by both Server Components
 * (for prefetch) and the browser hook (use-legal-pages.ts). The client receives
 * the Supabase client as an argument; this module never imports next/headers or
 * any cookie-bound server client (monorepo-import-guard).
 */
import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@pareto/db/types";
import { toAppError } from "@pareto/db/errors";
import type { PostgrestError } from "@supabase/supabase-js";

import { legalKeys } from "../query-keys/legal";
import { CACHE_TIERS } from "../query-config";

// ─── Raw shape (snake_case, mirrors get_all_legal_pages RPC) ─────────────────

// The generated database.types.ts does not yet include the get_all_legal_pages
// signature, so we narrow the call surface here rather than scattering `any`.
// PostgrestError shape is preserved on the error branch for toAppError compat.
type RpcCaller = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: PostgrestError | null }>;
};

export interface LegalPageRaw {
  slug: string;
  title: string;
  content_html: string;
  is_published: boolean;
  published_at: string | null;
  updated_at: string;
  updated_by: string | null;
  updated_by_name?: string | null;
}

// ─── DTO (camelCase, public contract) ────────────────────────────────────────

export interface LegalPage {
  slug: string;
  title: string;
  contentHtml: string;
  isPublished: boolean;
  publishedAt: string | null;
  updatedAt: string;
  updatedBy: string | null;
  updatedByName?: string | null;
}

// ─── Mapper ──────────────────────────────────────────────────────────────────

export function toLegalPage(raw: LegalPageRaw): LegalPage {
  return {
    slug: raw.slug,
    title: raw.title,
    contentHtml: raw.content_html,
    isPublished: raw.is_published,
    publishedAt: raw.published_at,
    updatedAt: raw.updated_at,
    updatedBy: raw.updated_by,
    updatedByName: raw.updated_by_name,
  };
}

/** Maps a raw array from get_all_legal_pages to DTO array. */
export function mapLegalPages(rawPages: LegalPageRaw[]): LegalPage[] {
  return rawPages.map(toLegalPage);
}

// ─── queryOptions factory ─────────────────────────────────────────────────────

/**
 * Canonical queryOptions factory for legal pages.
 *
 * Accepts a ParetoClient so callers decide the client type:
 *  - Server Component (RSC):  pass the cookie-bound server client for prefetch.
 *  - Browser hook:            pass createClient() from @pareto/db.
 *
 * staleTime: CACHE_TIERS.STANDARD (60s) — keeps a Realtime failsafe: if the
 * broadcast is missed, a focus/remount within 60s still triggers a fresh fetch.
 * STABLE (5min) would let drift persist for 5 minutes when Realtime breaks.
 */
export function legalPagesQueryOptions(client: ParetoClient) {
  return queryOptions({
    queryKey: legalKeys.all,
    staleTime: CACHE_TIERS.STANDARD,
    queryFn: async (): Promise<LegalPage[]> => {
      const { data, error } = await (client as unknown as RpcCaller).rpc(
        "get_all_legal_pages",
      );
      if (error) throw toAppError(error);
      return ((data ?? []) as LegalPageRaw[]).map(toLegalPage);
    },
  });
}
