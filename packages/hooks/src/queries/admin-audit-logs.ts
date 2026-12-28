import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@repo/db/storage";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";
import { cursorPageOf } from "./page-schemas";

const adminAuditLogsKeys = {
  list: (filters: object) => ["admin", "audit-logs", filters] as const,
};

const jsonRecord = z.record(z.string(), z.unknown());

const auditLogEntrySchema = z.object({
  id: z.string(),
  user_id: z.string().nullable(),
  user_public_id: z.string().nullable(),
  user_first_name: z.string().nullable(),
  user_last_name: z.string().nullable(),
  user_email: z.string().nullable(),
  user_avatar_url: z.string().nullable(),
  user_updated_at: z.string().nullable(),
  action: z.string(),
  entity_type: z.string().nullable(),
  entity_id: z.string().nullable(),
  before_data: jsonRecord.nullable(),
  after_data: jsonRecord.nullable(),
  ip_address: z.string().nullable(),
  created_at: z.string(),
});

const auditLogPageSchema = cursorPageOf(auditLogEntrySchema).extend({
  total_count: z.number().nullable(),
});

export interface AuditLogParams {
  cursor: string | null;
  pageSize: number;
  search: string | null;
  action: string | null;
  entityType: string | null;
  dateFrom: string | null;
  dateTo: string | null;
}

function toAuditLogEntry(raw: z.infer<typeof auditLogEntrySchema>, client: DbClient) {
  return {
    id: raw.id,
    userId: raw.user_id,
    userPublicId: raw.user_public_id,
    userFirstName: raw.user_first_name,
    userLastName: raw.user_last_name,
    userEmail: raw.user_email,
    userAvatarUrl: raw.user_avatar_url
      ? getPublicStorageUrl(
          client,
          STORAGE_BUCKETS.AVATARS,
          raw.user_avatar_url,
          raw.user_updated_at,
        )
      : null,
    action: raw.action,
    entityType: raw.entity_type,
    entityId: raw.entity_id,
    beforeData: raw.before_data,
    afterData: raw.after_data,
    ipAddress: raw.ip_address,
    createdAt: raw.created_at,
  };
}

export type AuditLogEntry = ReturnType<typeof toAuditLogEntry>;

export function adminAuditLogsQueryOptions(client: DbClient, params: AuditLogParams) {
  return liveQueryOptions(client, {
    read: "get_admin_audit_logs",
    args: {
      p_cursor: params.cursor ?? undefined,
      p_page_size: params.pageSize,
      p_search: params.search ?? undefined,
      p_action: params.action ?? undefined,
      p_entity_type: params.entityType ?? undefined,
      p_date_from: params.dateFrom ?? undefined,
      p_date_to: params.dateTo ?? undefined,
    },
    queryKey: adminAuditLogsKeys.list(params),
    staleTime: CACHE_TIERS.FRESH,
    keepPrevious: true,
    toData: (reply) => {
      const page = parseReply(auditLogPageSchema, reply, "get_admin_audit_logs");
      return {
        data: page.data.map((row) => toAuditLogEntry(row, client)),
        hasMore: page.has_more,
        nextCursor: page.next_cursor,
        totalCount: page.total_count ?? undefined,
      };
    },
  });
}
