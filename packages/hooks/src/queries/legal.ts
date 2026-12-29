import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";

export const legalKeys = {
  all: ["legal"] as const,
};

export const legalPageSchema = z.object({
  slug: z.string(),
  title: z.string(),
  content_html: z.string(),
  updated_at: z.string(),
});

export const publishedLegalPageSchema = legalPageSchema.extend({
  version: z.int().positive(),
});

export function toLegalPage(raw: z.infer<typeof legalPageSchema>) {
  return {
    slug: raw.slug,
    title: raw.title,
    contentHtml: raw.content_html,
    updatedAt: raw.updated_at,
  };
}

export type LegalPage = ReturnType<typeof toLegalPage>;

export function legalPagesQueryOptions(client: DbClient) {
  return liveQueryOptions(client, {
    read: "get_all_legal_pages",
    queryKey: legalKeys.all,
    staleTime: CACHE_TIERS.STANDARD,
    toData: (reply) =>
      parseReply(z.array(legalPageSchema), reply, "get_all_legal_pages").map(toLegalPage),
  });
}
