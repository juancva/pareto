import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@repo/db/types";
import { toAppError } from "@repo/db/errors";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@repo/db/storage";
import type { PaginatedCursorEnvelope } from "@repo/types";

import { adminAuditLogsKeys } from "../query-keys/admin";
import { CACHE_TIERS } from "../query-config";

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

export interface AuditLogsResponse {
  data: AuditLogEntry[];
  hasMore: boolean;
  nextCursor: string | null;
  totalCount: number | undefined;
}

export const ADMIN_AUDIT_LOGS_DEFAULT_PAGE_SIZE = 10;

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

export function toAuditLogEntry(raw: AuditLogEntryRaw, client: ParetoClient): AuditLogEntry {
  return {
    id: raw.id,
    userId: raw.user_id,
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

export function adminAuditLogsQueryOptions(client: ParetoClient, params?: AuditLogParams) {
  const filters = {
    cursor: params?.cursor ?? null,
    pageSize: params?.pageSize ?? ADMIN_AUDIT_LOGS_DEFAULT_PAGE_SIZE,
    search: params?.search ?? null,
    userId: params?.userId ?? null,
    action: params?.action ?? null,
    entityType: params?.entityType ?? null,
    dateFrom: params?.dateFrom ?? null,
    dateTo: params?.dateTo ?? null,
  };

  return queryOptions({
    queryKey: adminAuditLogsKeys.list(filters),
    queryFn: async (): Promise<AuditLogsResponse> => {
      const { data, error } = await client.rpc("get_admin_audit_logs", {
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

      const raw = data as unknown as PaginatedCursorEnvelope<AuditLogEntryRaw> & {
        total_count: number | null;
      };

      return {
        data: (raw.data ?? []).map((r: AuditLogEntryRaw) => toAuditLogEntry(r, client)),
        hasMore: Boolean(raw.has_more),
        nextCursor: raw.next_cursor,
        totalCount: raw.total_count ?? undefined,
      };
    },
    staleTime: CACHE_TIERS.FRESH,
    placeholderData: (prev: AuditLogsResponse | undefined) => prev,
  });
}
