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
  /**
   * Timestamp of the row the editor loaded with. RPC compares it to the live
   * row and raises ERRCODE 40001 if they differ (another admin saved between
   * load and save). Pass `null` to skip the check (first save for a slug).
   */
  expectedUpdatedAt?: string | null;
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

/**
 * Error thrown by useUpsertLegalPage when the RPC raises ERRCODE 40001.
 * UI layers can detect this via `instanceof LegalPageConflictError` or the
 * `code === "conflict"` property to show a reload-or-discard dialog.
 */
class LegalPageConflictError extends Error {
  readonly code = "conflict" as const;
  constructor(message = "Another admin edited this page while you were editing.") {
    super(message);
    this.name = "LegalPageConflictError";
  }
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
    mutationFn: async (input: UpsertLegalPageInput): Promise<LegalPageRaw> => {
      const supabase = createClient();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).rpc("upsert_legal_page", {
        p_slug: input.slug,
        p_title: input.title,
        p_content_html: input.contentHtml,
        p_is_published: input.isPublished,
        p_expected_updated_at: input.expectedUpdatedAt ?? null,
      });
      if (error) {
        if (error.code === "40001") {
          throw new LegalPageConflictError();
        }
        throw toAppError(error);
      }
      return data as LegalPageRaw;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: legalKeys.all });
    },
  });
}

export { useLegalPages, useUpsertLegalPage, LegalPageConflictError };
export type { LegalPage };
