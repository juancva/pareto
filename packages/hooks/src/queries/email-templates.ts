import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";

export const emailTemplateKeys = {
  all: ["email-templates"] as const,
};

const versionInUseSchema = z.object({
  template_key: z.string(),
  version: z.int().positive(),
  name: z.string(),
  subject: z.string().nullable(),
  body: z.looseObject({ type: z.string() }).nullable(),
  button_label: z.string().nullable(),
  button_url: z.string().nullable(),
  published_at: z.string(),
  published_by_name: z.string().nullable(),
});

function toEmailVersion(raw: z.infer<typeof versionInUseSchema>) {
  const { subject, body, button_label, button_url } = raw;
  return {
    key: raw.template_key,
    version: raw.version,
    name: raw.name,
    edited: subject !== null && body !== null ? { subject, body, button_label, button_url } : null,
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
