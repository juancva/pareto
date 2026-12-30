import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";
import { cursorPageOf } from "./page-schemas";

const HISTORY_PAGE_SIZE = 20;

export const emailTemplateKeys = {
  all: ["email-templates"] as const,
  history: (key: string, cursor: string | null) =>
    [...emailTemplateKeys.all, key, "history", { cursor }] as const,
  version: (key: string, version: number) =>
    [...emailTemplateKeys.all, key, "version", version] as const,
};

const contentSchema = z.object({
  subject: z.string().nullable(),
  body: z.looseObject({ type: z.string() }).nullable(),
  button_label: z.string().nullable(),
  button_url: z.string().nullable(),
});

const versionInUseSchema = contentSchema.extend({
  template_key: z.string(),
  version: z.int().positive(),
  name: z.string(),
  published_at: z.string(),
  published_by_name: z.string().nullable(),
});

const historyPageSchema = cursorPageOf(
  z.object({
    version: z.int().positive(),
    is_original: z.boolean(),
    published_at: z.string(),
    published_by_name: z.string().nullable(),
  }),
);

function toEditedContent(raw: z.infer<typeof contentSchema>) {
  const { subject, body, button_label, button_url } = raw;
  return subject !== null && body !== null ? { subject, body, button_label, button_url } : null;
}

function toEmailVersion(raw: z.infer<typeof versionInUseSchema>) {
  return {
    key: raw.template_key,
    version: raw.version,
    name: raw.name,
    edited: toEditedContent(raw),
    publishedAt: raw.published_at,
    publishedByName: raw.published_by_name,
  };
}

export type EmailVersion = ReturnType<typeof toEmailVersion>;

export function emailTemplatesQueryOptions(client: DbClient) {
  return liveQueryOptions(client, {
    read: "get_email_templates",
    queryKey: emailTemplateKeys.all,
    staleTime: CACHE_TIERS.STANDARD,
    toData: (reply) =>
      parseReply(z.array(versionInUseSchema), reply, "get_email_templates").map(toEmailVersion),
  });
}

export function emailHistoryQueryOptions(client: DbClient, key: string, cursor: string | null) {
  return liveQueryOptions(client, {
    read: "get_email_template_history",
    args: {
      p_template_key: key,
      p_cursor: cursor ?? undefined,
      p_page_size: HISTORY_PAGE_SIZE,
    },
    queryKey: emailTemplateKeys.history(key, cursor),
    staleTime: CACHE_TIERS.FRESH,
    keepPrevious: true,
    toData: (reply) => {
      const page = parseReply(historyPageSchema, reply, "get_email_template_history");
      return {
        data: page.data.map((row) => ({
          version: row.version,
          isOriginal: row.is_original,
          publishedAt: row.published_at,
          publishedByName: row.published_by_name,
        })),
        hasMore: page.has_more,
        nextCursor: page.next_cursor,
      };
    },
  });
}

export function emailVersionQueryOptions(
  client: DbClient,
  key: string,
  version: number,
  { enabled }: { enabled: boolean },
) {
  return liveQueryOptions(client, {
    read: "get_email_template_version",
    args: { p_template_key: key, p_version: version },
    queryKey: emailTemplateKeys.version(key, version),
    staleTime: CACHE_TIERS.STANDARD,
    enabled,
    toData: (reply) => ({
      edited: toEditedContent(parseReply(contentSchema, reply, "get_email_template_version")),
    }),
  });
}
