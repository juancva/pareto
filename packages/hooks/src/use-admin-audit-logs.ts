"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@pareto/db";
import type { ParetoClient } from "@pareto/db/types";
import { toAppError } from "@pareto/db/errors";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@pareto/db/storage";

import { adminKeys } from "./query-keys/admin";
import { CACHE_TIERS } from "./query-config";
import { useRealtimeChannel } from "./use-realtime-channel";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** Raw shape from get_admin_audit_logs RPC (snake_case). */
interface AuditLogEntryRaw {
  id: string;
  user_id: string | null;
  user_first_name: string | null;
  user_last_name: string | null;
  user_email: string | null;
  user_avatar_url: string | null;
  user_updated_at: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}

/** CamelCase DTO for UI consumption. */
export interface AuditLogEntry {
  id: string;
  userId: string | null;
  userFirstName: string | null;
  userLastName: string | null;
  userEmail: string | null;
  userAvatarUrl: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  beforeData: Record<string, unknown> | null;
  afterData: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

interface AuditLogsResponse {
  data: AuditLogEntry[];
  hasMore: boolean;
  nextCursor: string | null;
  totalCount: number | undefined;
}

export interface AuditLogParams {
  cursor?: string | null;
  pageSize?: number;
  search?: string | null;
  userId?: string | null;
  action?: string | null;
  entityType?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
}

/* ------------------------------------------------------------------ */
/*  Mapping                                                            */
/* ------------------------------------------------------------------ */

function toAuditLogEntry(raw: AuditLogEntryRaw, supabase: ParetoClient): AuditLogEntry {
  return {
    id: raw.id,
    userId: raw.user_id,
    userFirstName: raw.user_first_name,
    userLastName: raw.user_last_name,
    userEmail: raw.user_email,
    userAvatarUrl: raw.user_avatar_url
      ? getPublicStorageUrl(
          supabase,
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

/* ------------------------------------------------------------------ */
/*  Hook                                                               */
/* ------------------------------------------------------------------ */

export function useAdminAuditLogs(params: AuditLogParams) {
  useRealtimeChannel({
    channel: "admin-audit-logs-updates",
    event: "audit_log_created",
    invalidateKey: adminKeys.auditLogs(),
  });

  const filters = {
    cursor: params.cursor ?? null,
    pageSize: params.pageSize ?? 10,
    search: params.search ?? null,
    userId: params.userId ?? null,
    action: params.action ?? null,
    entityType: params.entityType ?? null,
    dateFrom: params.dateFrom ?? null,
    dateTo: params.dateTo ?? null,
  };

  return useQuery({
    queryKey: adminKeys.auditLogs(filters),
    queryFn: async (): Promise<AuditLogsResponse> => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_admin_audit_logs", {
        p_cursor: filters.cursor ?? undefined,
        p_page_size: filters.pageSize,
        p_search: filters.search ?? undefined,
        p_user_id: filters.userId ?? undefined,
        p_action: filters.action ?? undefined,
        p_entity_type: filters.entityType ?? undefined,
        p_date_from: filters.dateFrom ?? undefined,
        p_date_to: filters.dateTo ?? undefined,
      });
      if (error) throw toAppError(error);

      const raw = data as unknown as {
        data: AuditLogEntryRaw[];
        has_more: boolean;
        next_cursor: string | null;
        total_count: number | null;
      };

      return {
        data: (raw.data ?? []).map((r) => toAuditLogEntry(r, supabase)),
        hasMore: Boolean(raw.has_more),
        nextCursor: raw.next_cursor,
        totalCount: raw.total_count ?? undefined,
      };
    },
    // S4-S01: FRESH tier (30s), not REALTIME (0ms). Realtime broadcast above
    // invalidates on insert; staleTime is the failsafe for channel drops.
    // REALTIME (0ms) caused double-invalidation: every remount refetched.
    staleTime: CACHE_TIERS.FRESH,
    placeholderData: (prev: AuditLogsResponse | undefined) => prev,
    meta: { errorHandler: (err: unknown) => console.error("[pareto/hooks] query error", err) },
  });
}
