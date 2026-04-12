"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@blueprint/db";
import { toAppError } from "@blueprint/db/errors";

import { legalKeys } from "./query-keys/legal";
import { CACHE_TIERS } from "./query-config";
import { useRealtimeLegalPages } from "./use-realtime-legal-pages";
/** Mirrors UpsertLegalPageInput from apps/web/lib/schemas/legal-page.ts. */
interface UpsertLegalPageInput {
  slug: "terms" | "privacy";
  title: string;
  contentHtml: string;
  isPublished: boolean;
}

/** Raw shape from get_all_legal_pages RPC (snake_case). */
interface LegalPageRaw {
  slug: string;
  title: string;
  content_html: string;
  is_published: boolean;
  published_at: string | null;
  updated_at: string;
  updated_by: string | null;
  updated_by_name?: string | null;
}

interface LegalPage {
  slug: string;
  title: string;
  contentHtml: string;
  isPublished: boolean;
  publishedAt: string | null;
  updatedAt: string;
  updatedBy: string | null;
  updatedByName?: string | null;
}

function toLegalPage(raw: LegalPageRaw): LegalPage {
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

function useLegalPages(initialData?: LegalPage[]) {
  useRealtimeLegalPages();

  return useQuery({
    queryKey: legalKeys.all,
    staleTime: CACHE_TIERS.STABLE,
    initialData,
    queryFn: async () => {
      const supabase = createClient();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).rpc("get_all_legal_pages");
      if (error) throw toAppError(error);
      return ((data ?? []) as LegalPageRaw[]).map(toLegalPage);
    },
  });
}

function useUpsertLegalPage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpsertLegalPageInput) => {
      const supabase = createClient();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).rpc("upsert_legal_page", {
        p_slug: input.slug,
        p_title: input.title,
        p_content_html: input.contentHtml,
        p_is_published: input.isPublished,
      });
      if (error) throw toAppError(error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: legalKeys.all });
    },
    onError: () => {
      // Error propagates to the caller via the mutation result.
    },
  });
}

export { useLegalPages, useUpsertLegalPage };
export type { LegalPage };
