"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@blueprint/db";
import { toAppError } from "@blueprint/db/errors";

import { legalKeys } from "./query-keys/legal";
import { CACHE_TIERS } from "./query-config";
/** Mirrors UpsertLegalPageInput from apps/web/lib/schemas/legal-page.ts. */
interface UpsertLegalPageInput {
  slug: "terms" | "privacy";
  title: string;
  content_html: string;
  is_published: boolean;
}

interface LegalPage {
  slug: string;
  title: string;
  content_html: string;
  is_published: boolean;
  published_at: string | null;
  updated_at: string;
  updated_by: string | null;
}

function useLegalPages(initialData?: LegalPage[]) {
  return useQuery({
    queryKey: legalKeys.all,
    staleTime: CACHE_TIERS.STABLE,
    initialData,
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_all_legal_pages");
      if (error) throw toAppError(error);
      return (data ?? []) as LegalPage[];
    },
  });
}

function useUpsertLegalPage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpsertLegalPageInput) => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("upsert_legal_page", {
        p_slug: input.slug,
        p_title: input.title,
        p_content_html: input.content_html,
        p_is_published: input.is_published,
      });
      if (error) throw toAppError(error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: legalKeys.all });
    },
    onError: (err) => reportError(err),
  });
}

export { useLegalPages, useUpsertLegalPage };
export type { LegalPage };
