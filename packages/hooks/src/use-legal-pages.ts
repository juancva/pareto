"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@pareto/db";
import { toAppError } from "@pareto/db/errors";

import { legalKeys } from "./query-keys/legal";
import { CACHE_TIERS } from "./query-config";
import { useRealtimeChannel } from "./use-realtime-channel";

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
 * Error thrown when the upsert_legal_page RPC raises ERRCODE 40001 with the
 * "concurrent_modification" signal. The browser hook that originally threw
 * this was removed (the RPC is REVOKEd from authenticated and now reachable
 * only via apps/web/lib/actions/admin/upsert-legal-page.ts), but the error
 * contract is still consumed in two places:
 *  - apps/web/components/admin/admin-settings-tabs.tsx wraps the server-action
 *    `conflict` envelope by throwing this class, so the editor can branch on
 *    it via `instanceof`.
 *  - apps/web/components/admin/legal-page-editor.tsx catches it to open the
 *    conflict AlertDialog.
 *
 * `currentUpdatedAt` lets the UI adopt the live baseline without an extra
 * refetch. Falls back to null when the server-action error envelope omits it.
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

export { useLegalPages, LegalPageConflictError };
export type { LegalPage };
