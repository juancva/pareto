/**
 * Admin users entity: raw types, DTO, mapper, and queryOptions factory.
 *
 * NO "use client" directive — this module is imported by both Server Components
 * (for prefetch) and the browser hook (use-admin-users.ts). The client receives
 * the Supabase client as an argument; this module never imports next/headers or
 * any cookie-bound server client (monorepo-import-guard).
 */
import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@pareto/db/types";
import { toAppError } from "@pareto/db/errors";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@pareto/db/storage";
import type { PaginatedOffsetEnvelope } from "@pareto/types";

import { adminUsersKeys } from "../query-keys/admin";
import { CACHE_TIERS } from "../query-config";

// ─── Raw shape (snake_case, mirrors get_admin_users RPC) ─────────────────────

/** Raw shape from get_admin_users RPC (snake_case). */
interface AdminUserRaw {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  app_role: "admin" | "standard";
  org_role: "owner" | "admin" | "member";
  is_active: boolean;
  created_at: string;
  updated_at: string;
  deactivated_at: string | null;
  last_sign_in_at: string | null;
  last_active_at: string | null;
}

// ─── DTO (camelCase, public contract) ────────────────────────────────────────

/** CamelCase DTO for UI consumption. */
export interface AdminUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  appRole: "admin" | "standard";
  orgRole: "owner" | "admin" | "member";
  isActive: boolean;
  createdAt: string;
  deactivatedAt: string | null;
  lastSignInAt: string | null;
  lastActiveAt: string | null;
}

export interface AdminUsersResponse {
  users: AdminUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** Parameters for admin users query. All fields are optional: mobile callers
 *  may invoke useAdminUsers() with no arguments. */
export interface AdminUsersParams {
  page?: number;
  pageSize?: number;
  search?: string;
  role?: string | null;
  status?: string | null;
  sortBy?: string | null;
  sortDir?: string | null;
}

// ─── Mapper ──────────────────────────────────────────────────────────────────

export function toAdminUser(raw: AdminUserRaw, client: ParetoClient): AdminUser {
  return {
    id: raw.id,
    email: raw.email,
    firstName: raw.first_name,
    lastName: raw.last_name,
    avatarUrl: raw.avatar_url
      ? getPublicStorageUrl(client, STORAGE_BUCKETS.AVATARS, raw.avatar_url, raw.updated_at)
      : null,
    appRole: raw.app_role,
    orgRole: raw.org_role,
    isActive: raw.is_active,
    createdAt: raw.created_at,
    deactivatedAt: raw.deactivated_at,
    lastSignInAt: raw.last_sign_in_at,
    lastActiveAt: raw.last_active_at,
  };
}

// ─── queryOptions factory ─────────────────────────────────────────────────────

/**
 * Canonical queryOptions factory for the admin users list.
 *
 * Accepts a ParetoClient so callers decide the client type:
 *  - Server Component (RSC):  pass the cookie-bound server client for prefetch.
 *  - Browser hook:            pass createClient() from @pareto/db.
 *
 * Param normalization (defaults) lives HERE so the queryKey produced for the
 * server prefetch is identical to the one the browser useQuery produces. If the
 * page reads the same nuqs searchParams the table does, the prefetch hits the
 * exact same cache slot and hydration is a no-op (no skeleton, no refetch).
 */
export function adminUsersQueryOptions(client: ParetoClient, params?: AdminUsersParams) {
  const filters = {
    page: params?.page ?? 1,
    pageSize: params?.pageSize ?? 10,
    search: params?.search ?? "",
    role: params?.role ?? null,
    status: params?.status ?? null,
    sortBy: params?.sortBy ?? null,
    sortDir: params?.sortDir ?? null,
  };

  return queryOptions({
    queryKey: adminUsersKeys.list(filters),
    queryFn: async (): Promise<AdminUsersResponse> => {
      const { data, error } = await client.rpc("get_admin_users", {
        p_page: filters.page,
        p_page_size: filters.pageSize,
        p_search: filters.search,
        p_role: filters.role ?? undefined,
        p_status: filters.status ?? undefined,
        p_sort_by: filters.sortBy ?? "created_at",
        p_sort_dir: filters.sortDir ?? "desc",
      });
      if (error) throw toAppError(error);

      // RPC returns Json (generated types have no signature for this envelope shape).
      const raw = data as unknown as PaginatedOffsetEnvelope<AdminUserRaw>;
      return {
        users: (raw.data ?? []).map((r: AdminUserRaw) => toAdminUser(r, client)),
        total: raw.total ?? 0,
        page: raw.page ?? 0,
        pageSize: raw.page_size ?? 0,
        totalPages: raw.total_pages ?? 0,
      };
    },
    // S4-S01: FRESH tier (30s), not REALTIME (0ms). The Realtime broadcast in the
    // hook is the freshness source (invalidates on user_updated). staleTime is the
    // failsafe window when realtime is missed (channel reconnect in flight, network
    // blip). REALTIME (0ms) would cause double-invalidation: every remount and
    // window-focus refetches independently of realtime.
    staleTime: CACHE_TIERS.FRESH,
    placeholderData: (prev) => prev,
  });
}
