"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@blueprint/db";
import { toAppError } from "@blueprint/db/errors";

import { legalKeys } from "./query-keys/legal";
import { CACHE_TIERS } from "./query-config";
import { useRealtimeChannel } from "./use-realtime-channel";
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
 * UI layers should detect via `instanceof LegalPageConflictError`.
 *
 * `currentUpdatedAt` is parsed from the Postgres error DETAIL payload so the
 * UI can adopt the live baseline directly without an extra refetch round-trip.
 * Falls back to null only when DETAIL parsing fails (defensive).
 */
class LegalPageConflictError extends Error {
  readonly code = "conflict" as const;
  readonly currentUpdatedAt: string | null;
  constructor(
    currentUpdatedAt: string | null = null,
    message = "Another admin edited this page while you were editing.",
  ) {
    super(message);
    this.name = "LegalPageConflictError";
    this.currentUpdatedAt = currentUpdatedAt;
  }
}

/** Parse `current_updated_at` from the Postgres error DETAIL payload. */
function parseConflictDetail(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const detail = (error as { details?: unknown }).details;
  // Defensive: postgrest-js currently returns DETAIL as a JSON string, but
  // a future SDK version that pre-parses to an object should still resolve
  // cleanly. Handle both shapes.
  if (detail && typeof detail === "object") {
    const ts = (detail as { current_updated_at?: unknown }).current_updated_at;
    return typeof ts === "string" ? ts : null;
  }
  if (typeof detail !== "string" || detail.length === 0) return null;
  try {
    const parsed = JSON.parse(detail);
    const ts = (parsed as { current_updated_at?: unknown }).current_updated_at;
    return typeof ts === "string" ? ts : null;
  } catch {
    return null;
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

// The generated database.types.ts does not yet include the 5-arg
// upsert_legal_page or get_all_legal_pages signatures, so we narrow the call
// surface here rather than scattering `any` through the codebase. PostgrestError
// shape is preserved on the error branch for compatibility with toAppError.
import type { PostgrestError } from "@supabase/supabase-js";
type RpcCaller = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: PostgrestError | null }>;
};

function useLegalPages(initialData?: LegalPage[]) {
  useRealtimeChannel({
    channel: "legal-pages-updates",
    event: "legal_page_changed",
    invalidateKey: legalKeys.all,
  });

  return useQuery({
    queryKey: legalKeys.all,
    // STANDARD (60s) keeps a Realtime failsafe: if the broadcast is missed,
    // a focus/remount within 60s still triggers a fresh fetch. STABLE (5min)
    // would let drift persist for 5 minutes when Realtime breaks.
    staleTime: CACHE_TIERS.STANDARD,
    initialData,
    // Without this, React Query treats initialData as age=0 (immediately stale)
    // and refetches on every mount, defeating the staleTime above. Setting it to
    // now() means a server-prefetched payload counts as fresh for staleTime.
    initialDataUpdatedAt: initialData ? Date.now() : undefined,
    queryFn: async () => {
      const supabase = createClient() as unknown as RpcCaller;
      const { data, error } = await supabase.rpc("get_all_legal_pages");
      if (error) throw toAppError(error);
      return ((data ?? []) as LegalPageRaw[]).map(toLegalPage);
    },
  });
}

function useUpsertLegalPage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpsertLegalPageInput): Promise<LegalPageRaw> => {
      const supabase = createClient() as unknown as RpcCaller;
      const { data, error } = await supabase.rpc("upsert_legal_page", {
        p_slug: input.slug,
        p_title: input.title,
        p_content_html: input.contentHtml,
        p_is_published: input.isPublished,
        p_expected_updated_at: input.expectedUpdatedAt ?? null,
      });
      if (error) {
        // Match on code AND message text: 40001 (serialization_failure) is a
        // generic Postgres SQLSTATE, but our RPC raises with the specific
        // message "concurrent_modification". Matching both prevents future
        // RPCs that hit real serialization failures from being mis-classified
        // as optimistic-concurrency conflicts.
        const errCode = (error as { code?: unknown }).code;
        const errMessage = (error as { message?: unknown }).message;
        if (errCode === "40001" && typeof errMessage === "string"
            && errMessage.includes("concurrent_modification")) {
          throw new LegalPageConflictError(parseConflictDetail(error));
        }
        throw toAppError(error);
      }
      return data as LegalPageRaw;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: legalKeys.all });
    },
    onError: (err) => {
      // Conflict errors are handled by the UI; only log unexpected ones so
      // forks have a default observability path. Caller still receives the
      // thrown error and can branch on `instanceof LegalPageConflictError`.
      if (!(err instanceof LegalPageConflictError)) {
        console.error("[useUpsertLegalPage] unexpected mutation error", err);
      }
    },
  });
}

export { useLegalPages, useUpsertLegalPage, LegalPageConflictError };
export type { LegalPage };
