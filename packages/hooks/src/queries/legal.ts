import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@repo/db/types";
import { toAppError } from "@repo/db/errors";
import type { PostgrestError } from "@supabase/supabase-js";

import { legalKeys } from "../query-keys/legal";
import { CACHE_TIERS } from "../query-config";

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

export function mapLegalPages(rawPages: LegalPageRaw[]): LegalPage[] {
  return rawPages.map(toLegalPage);
}

export function legalPagesQueryOptions(client: ParetoClient) {
  return queryOptions({
    queryKey: legalKeys.all,
    staleTime: CACHE_TIERS.STANDARD,
    queryFn: async (): Promise<LegalPage[]> => {
      const { data, error } = await (client as unknown as RpcCaller).rpc("get_all_legal_pages");
      if (error) throw toAppError(error);
      return ((data ?? []) as LegalPageRaw[]).map(toLegalPage);
    },
  });
}
