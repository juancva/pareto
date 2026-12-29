"use server";

import { z } from "zod/v4";
import { updateTag } from "next/cache";
import { parseReply } from "@repo/db/parse-reply";
import { hasVisibleText } from "@repo/validators";
import { legalPageSchema, toLegalPage } from "@repo/hooks";
import { requireAdminAction } from "@/lib/auth/action-guards";
import { withAction } from "@/lib/actions/with-action";
import { actionFail } from "@/lib/actions/types";
import { sanitizeLegalPageHtml } from "@/lib/sanitize-html";
import { createServiceClient } from "@/lib/supabase/service";
import { logAudit } from "@/lib/logging";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";
import { LEGAL_PAGES_TAG } from "@/lib/legal/get-legal-page";
import { LEGAL_PAGES, LEGAL_SLUGS } from "@/lib/legal/legal-pages";

const upsertLegalPageSchema = z.object({
  slug: z.enum(LEGAL_SLUGS),
  contentHtml: z.string().max(200_000),
  expectedUpdatedAt: z.string().nullable().optional(),
});

export async function upsertLegalPageAction(raw: unknown) {
  return withAction("legal-pages.upsert", requireAdminAction, async ({ profile }) => {
    const parsed = upsertLegalPageSchema.safeParse(raw);
    if (!parsed.success) return actionFail("invalid_input");
    const input = parsed.data;
    const { title } = LEGAL_PAGES[input.slug];

    const safeHtml = sanitizeLegalPageHtml(input.contentHtml);
    if (!hasVisibleText(safeHtml)) return actionFail("legal_page_empty");

    const service = createServiceClient();
    const rpcArgs = {
      p_slug: input.slug,
      p_title: title,
      p_content_html: safeHtml,
      p_is_published: true,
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
      afterData: { slug: input.slug, title },
    });

    return toLegalPage(parseReply(legalPageSchema, data, "upsert_legal_page"));
  });
}
