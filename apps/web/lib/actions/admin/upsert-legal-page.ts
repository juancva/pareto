"use server";

import { z } from "zod/v4";
import { updateTag } from "next/cache";
import { parseReply } from "@repo/db/parse-reply";
import { hasVisibleText } from "@repo/validators";
import { legalPageSchema, toLegalPage } from "@repo/hooks";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import { sanitizeLegalPageHtml } from "@/lib/sanitize-html";
import { createServiceClient } from "@/lib/supabase/service";
import { logAudit } from "@/lib/logging";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";
import { LEGAL_PAGES_TAG } from "@/lib/legal/get-legal-page";
import { LEGAL_SLUGS } from "@/lib/legal/legal-pages";

const upsertLegalPageSchema = z.object({
  slug: z.enum(LEGAL_SLUGS),
  title: z.string().min(1).max(200),
  contentHtml: z.string().max(200_000),
  isPublished: z.boolean(),
  expectedUpdatedAt: z.string().nullable().optional(),
});

export async function upsertLegalPageAction(raw: unknown) {
  return withAction("legal-pages.upsert", { guard: "admin" }, async ({ profile }) => {
    const parsed = upsertLegalPageSchema.safeParse(raw);
    if (!parsed.success) return actionFail("invalid_input");
    const input = parsed.data;

    const safeHtml = sanitizeLegalPageHtml(input.contentHtml);
    if (input.isPublished && !hasVisibleText(safeHtml)) return actionFail("legal_page_empty");

    const service = createServiceClient();
    const rpcArgs = {
      p_slug: input.slug,
      p_title: input.title,
      p_content_html: safeHtml,
      p_is_published: input.isPublished,
      p_expected_updated_at: input.expectedUpdatedAt ?? undefined,
      p_actor_id: profile.id,
    };

    const { data, error } = await service.rpc("upsert_legal_page", rpcArgs);
    if (error) throw error;

    updateTag(LEGAL_PAGES_TAG);

    void logAudit({
      userId: profile.id,
      action: AUDIT_ACTIONS.LEGAL_PAGE_UPDATED,
      entityType: ENTITY_TYPES.LEGAL_PAGE,
      entityId: input.slug,
      afterData: {
        slug: input.slug,
        title: input.title,
        isPublished: input.isPublished,
      },
    });

    return toLegalPage(parseReply(legalPageSchema, data, "upsert_legal_page"));
  });
}
