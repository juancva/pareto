import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";
import { cursorPageOf } from "./page-schemas";

const adminAuditLogKeys = {
  list: (filters: object) => ["admin", "audit-log", filters] as const,
};

const jsonRecord = z.record(z.string(), z.unknown());

const auditLogEntrySchema = z.object({
  id: z.string(),
  actor_public_id: z.string().nullable(),
  actor_first_name: z.string().nullable(),
  actor_last_name: z.string().nullable(),
  actor_email: z.string().nullable(),
  action: z.string(),
  entity_type: z.string().nullable(),
  entity_id: z.string().nullable(),
  organization_public_id: z.string().nullable(),
  before_data: jsonRecord.nullable(),
  after_data: jsonRecord.nullable(),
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

function toAuditLogEntry(raw: z.infer<typeof auditLogEntrySchema>) {
  return {
    id: raw.id,
    actorPublicId: raw.actor_public_id,
    actorFirstName: raw.actor_first_name,
    actorLastName: raw.actor_last_name,
    actorEmail: raw.actor_email,
    action: raw.action,
    entityType: raw.entity_type,
    entityId: raw.entity_id,
    organizationPublicId: raw.organization_public_id,
    beforeData: raw.before_data,
    afterData: raw.after_data,
    createdAt: raw.created_at,
  };
}

export type AuditLogEntry = ReturnType<typeof toAuditLogEntry>;

export function adminAuditLogQueryOptions(client: DbClient, params: AuditLogParams) {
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
    queryKey: adminAuditLogKeys.list(params),
    staleTime: CACHE_TIERS.FRESH,
    keepPrevious: true,
    toData: (reply) => {
      const page = parseReply(auditLogPageSchema, reply, "get_admin_audit_logs");
      return {
        data: page.data.map(toAuditLogEntry),
        hasMore: page.has_more,
        nextCursor: page.next_cursor,
        totalCount: page.total_count ?? undefined,
      };
    },
  });
}
