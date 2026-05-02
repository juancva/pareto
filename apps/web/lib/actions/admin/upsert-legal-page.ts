"use server";

import { z } from "zod/v4";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import { sanitizeLegalPageHtml } from "@/lib/sanitize-html";

const upsertLegalPageSchema = z.object({
  slug: z.enum(["terms", "privacy"]),
  title: z.string().min(1).max(200),
  contentHtml: z.string().max(200_000),
  isPublished: z.boolean(),
  /** Pass null on first save for a slug; otherwise the row's current updated_at. */
  expectedUpdatedAt: z.string().nullable().optional(),
});

export type UpsertLegalPageInput = z.infer<typeof upsertLegalPageSchema>;

interface UpsertLegalPageResult {
  slug: string;
  title: string;
  contentHtml: string;
  isPublished: boolean;
  publishedAt: string | null;
  updatedAt: string;
  updatedBy: string | null;
  updatedByName: string | null;
}

interface UpsertLegalPageRpcRow {
  slug: string;
  title: string;
  content_html: string;
  is_published: boolean;
  published_at: string | null;
  updated_at: string;
  updated_by: string | null;
  updated_by_name: string | null;
}

/**
 * Server action to upsert a legal page (terms / privacy).
 *
 * Why a server action instead of calling the RPC straight from the client:
 * the RPC stores HTML verbatim, and an admin cookie could otherwise be used
 * to write XSS payloads that bypass the client editor. Sanitizing here means
 * the rendered HTML is always a subset of what the RPC accepts, regardless
 * of how the request reached us.
 *
 * Defense-in-depth:
 *  - withAction guard="admin" rejects non-admins before the RPC.
 *  - sanitizeLegalPageHtml strips script/iframe/style, on* attrs, and
 *    javascript:/data: URIs (allowed: h1-h6, p, strong, em, u, a[http|https|
 *    mailto], ul, ol, li, blockquote, br).
 *  - The RPC itself re-checks app_role inside SECURITY DEFINER.
 *
 * Optimistic-concurrency surface (40001 + "concurrent_modification") is
 * preserved: withAction maps it to ActionError code "conflict".
 */
export async function upsertLegalPageAction(raw: unknown) {
  const parsed = upsertLegalPageSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.join(".") || "input";
    const message = issue?.message ?? "Invalid input.";
    return actionFail("invalid_input", `${path}: ${message}`);
  }
  const input = parsed.data;

  const safeHtml = sanitizeLegalPageHtml(input.contentHtml);

  return withAction<UpsertLegalPageResult, "admin">(
    "legal-pages.upsert",
    { guard: "admin" },
    async ({ supabase }) => {
      // Cast: the generated database.types.ts may not yet expose the 5-arg
      // signature; the RPC has been deployed since the optimistic-concurrency
      // migration. Same narrowing pattern as packages/hooks/use-legal-pages.
      const rpcArgs = {
        p_slug: input.slug,
        p_title: input.title,
        p_content_html: safeHtml,
        p_is_published: input.isPublished,
        p_expected_updated_at: input.expectedUpdatedAt ?? null,
      };

      const rpc = supabase.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
      const { data, error } = await rpc("upsert_legal_page", rpcArgs);
      if (error) throw error;
      const row = data as UpsertLegalPageRpcRow;
      return {
        slug: row.slug,
        title: row.title,
        contentHtml: row.content_html,
        isPublished: row.is_published,
        publishedAt: row.published_at,
        updatedAt: row.updated_at,
        updatedBy: row.updated_by,
        updatedByName: row.updated_by_name,
      };
    },
  );
}
