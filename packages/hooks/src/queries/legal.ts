import { queryOptions } from "@tanstack/react-query";
import { z } from "zod/v4";
import type { ParetoClient } from "@repo/db/types";
import { toAppError } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";

import { legalKeys } from "../query-keys/legal";
import { CACHE_TIERS } from "../query-config";

export const legalPageSchema = z.object({
  slug: z.string(),
  title: z.string(),
  content_html: z.string(),
  is_published: z.boolean(),
  published_at: z.string().nullable(),
  updated_at: z.string(),
  updated_by: z.string().nullable(),
  updated_by_name: z.string().nullable(),
});

export const publishedLegalPageSchema = legalPageSchema
  .pick({ slug: true, title: true, content_html: true, updated_at: true })
  .extend({ version: z.int().positive() });

export interface LegalPage {
  slug: string;
  title: string;
  contentHtml: string;
  isPublished: boolean;
  publishedAt: string | null;
  updatedAt: string;
  updatedBy: string | null;
  updatedByName: string | null;
}

export function toLegalPage(raw: z.infer<typeof legalPageSchema>): LegalPage {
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

export function legalPagesQueryOptions(client: ParetoClient) {
  return queryOptions({
    queryKey: legalKeys.all,
    staleTime: CACHE_TIERS.STANDARD,
    queryFn: async (): Promise<LegalPage[]> => {
      const { data, error } = await client.rpc("get_all_legal_pages");
      if (error) throw toAppError(error);
      return parseReply(z.array(legalPageSchema), data, "get_all_legal_pages").map(toLegalPage);
    },
  });
}
