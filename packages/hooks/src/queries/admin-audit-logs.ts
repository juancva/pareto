/**
 * Admin audit logs entity: raw types, DTO, mapper, and queryOptions factory.
 *
 * NO "use client" directive — this module is imported by both Server Components
 * (for prefetch) and the browser hook (use-admin-audit-logs.ts). The client
 * receives the Supabase client as an argument; this module never imports
 * next/headers or any cookie-bound server client (monorepo-import-guard).
 */
import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@pareto/db/types";
import { toAppError } from "@pareto/db/errors";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@pareto/db/storage";
import type { PaginatedCursorEnvelope } from "@pareto/types";

import { adminAuditLogsKeys } from "../query-keys/admin";
import { CACHE_TIERS } from "../query-config";

// ─── Raw shape (snake_case, mirrors get_admin_audit_logs RPC) ────────────────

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

// ─── DTO (camelCase, public contract) ────────────────────────────────────────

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

export interface AuditLogsResponse {
  data: AuditLogEntry[];
  hasMore: boolean;
  nextCursor: string | null;
  totalCount: number | undefined;
}

/**
 * Default page size for the admin audit logs table. SSoT shared by the factory
 * default below AND the nuqs `page-size` URL default (apps/web search-params).
 * Both must use this constant so the RSC prefetch queryKey and the client
 * refetch queryKey agree; a divergence causes a skeleton flash + double fetch.
 * Intentionally 10 (matches FIXED_ADMIN_TABLE_PAGE_SIZE in the web pagination
 * UI); the RPC's own `p_page_size DEFAULT 20` is only a fallback for param-less
 * direct callers and is never reached from the app (callers always pass this).
 */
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

// ─── Mapper ──────────────────────────────────────────────────────────────────

export function toAuditLogEntry(raw: AuditLogEntryRaw, client: ParetoClient): AuditLogEntry {
  return {
    id: raw.id,
    userId: raw.user_id,
    userFirstName: raw.user_first_name,
    userLastName: raw.user_last_name,
    userEmail: raw.user_email,
    userAvatarUrl: raw.user_avatar_url
      ? getPublicStorageUrl(client, STORAGE_BUCKETS.AVATARS, raw.user_avatar_url, raw.user_updated_at)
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

// ─── queryOptions factory ─────────────────────────────────────────────────────

/**
 * Canonical queryOptions factory for the admin audit logs (cursor-paginated).
 *
 * Accepts a ParetoClient so callers decide the client type:
 *  - Server Component (RSC):  pass the cookie-bound server client for prefetch.
 *  - Browser hook:            pass createClient() from @pareto/db.
 *
 * Param normalization lives HERE so the queryKey for the server prefetch is
 * identical to the one the browser useQuery produces. The cursor is client-only
 * navigation state (React state, not URL): a server prefetch always targets the
 * first page (cursor null), which is the cursor the table mounts with, so the
 * keys match and hydration is a no-op.
 */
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

      // RPC returns Json (generated types have no signature for this envelope shape).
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
    // S4-S01: FRESH tier (30s), not REALTIME (0ms). The Realtime broadcast in the
    // hook invalidates on insert; staleTime is the failsafe for channel drops.
    // REALTIME (0ms) caused double-invalidation: every remount refetched.
    staleTime: CACHE_TIERS.FRESH,
    placeholderData: (prev: AuditLogsResponse | undefined) => prev,
  });
}
