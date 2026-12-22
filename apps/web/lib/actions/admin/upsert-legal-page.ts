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
  expectedUpdatedAt: z.string().nullable().optional(),
});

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

// WHY: the RPC stores HTML verbatim, so this server-side sanitizing is the only XSS barrier.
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
      const service = createServiceClient();
      const rpcArgs = {
        p_slug: input.slug,
        p_title: input.title,
        p_content_html: safeHtml,
        p_is_published: input.isPublished,
        p_expected_updated_at: input.expectedUpdatedAt ?? undefined,
        p_actor_id: user.id,
      };

      const { data, error } = await service.rpc("upsert_legal_page", rpcArgs);
      if (error) throw error;
      const row = data as unknown as UpsertLegalPageRpcRow;

      // WHY: revalidateTag would serve the stale page once more; updateTag expires it at once.
      updateTag(LEGAL_PAGES_TAG);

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
