"use server";

import { z } from "zod/v4";
import { updateTag } from "next/cache";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import { sanitizeLegalPageHtml } from "@/lib/sanitize-html";
import { createServiceClient } from "@/lib/supabase/service";
import { logAudit } from "@/lib/logging";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";
import { LEGAL_PAGES_TAG } from "@/lib/legal/get-legal-page";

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
 *  - The RPC is REVOKEd from the authenticated role (Wave 3F migration),
 *    so direct devtools calls bypassing the sanitizer fail with 401.
 *    Only service_role can reach it; this action is the only path.
 *  - The RPC itself re-checks app_role on the actor id we pass in.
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
    async ({ user }) => {
      // The user-scoped supabase client cannot call upsert_legal_page anymore
      // (REVOKEd from authenticated). Use the service client and pass the
      // verified admin id explicitly via p_actor_id; the RPC re-checks the
      // app_role on that id, so a stolen service key alone still cannot
      // edit pages without naming a real admin.
      const service = createServiceClient();
      const rpcArgs = {
        p_slug: input.slug,
        p_title: input.title,
        p_content_html: safeHtml,
        p_is_published: input.isPublished,
        // Omit when absent: the RPC's p_expected_updated_at DEFAULTs to NULL,
        // so undefined (dropped from the JSON body) and null are equivalent.
        // The generated type makes this arg optional (string | undefined), not
        // nullable, so passing null would not type-check.
        p_expected_updated_at: input.expectedUpdatedAt ?? undefined,
        p_actor_id: user.id,
      };

      const { data, error } = await service.rpc("upsert_legal_page", rpcArgs);
      if (error) throw error;
      const row = data as unknown as UpsertLegalPageRpcRow;

      // Bust the tag-cached public legal pages (lib/legal/get-legal-page.ts).
      // MUST be updateTag (hard expire, read-your-writes), NOT revalidateTag:
      // in Next 16 revalidateTag is stale-while-revalidate, so the FIRST
      // request after it (the anon tab's debounced router.refresh, ~1s later)
      // would be served the OLD entry and no further refresh would follow
      // (verified live 2026-06-10). updateTag guarantees that refresh
      // recomputes; already-open tabs get the broadcast-driven refresh.
      updateTag(LEGAL_PAGES_TAG);

      // Compliance-grade audit: legal pages (terms, privacy) are the kind of
      // content forks must be able to prove "who changed it and when". Fire-
      // and-forget so a logging failure never rolls back a legitimate edit;
      // the RPC itself is atomic, the audit is best-effort observability.
      // entityType=SETTING with entityId=`legal_page:{slug}` keeps the audit
      // schema compact (no new entity constant for a single use case).
      void logAudit({
        userId: user.id,
        action: AUDIT_ACTIONS.SETTING_UPDATED,
        entityType: ENTITY_TYPES.SETTING,
        entityId: `legal_page:${input.slug}`,
        afterData: {
          slug: row.slug,
          title: row.title,
          isPublished: row.is_published,
        },
      });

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
