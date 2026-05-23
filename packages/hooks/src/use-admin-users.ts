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

/* ------------------------------------------------------------------ */
/*  Mapping                                                            */
/* ------------------------------------------------------------------ */

function toAdminUser(raw: AdminUserRaw, supabase: ParetoClient): AdminUser {
  return {
    id: raw.id,
    email: raw.email,
    firstName: raw.first_name,
    lastName: raw.last_name,
    avatarUrl: raw.avatar_url
      ? getPublicStorageUrl(supabase, STORAGE_BUCKETS.AVATARS, raw.avatar_url, raw.updated_at)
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

/* ------------------------------------------------------------------ */
/*  Hook                                                               */
/* ------------------------------------------------------------------ */

/** Fetches the admin users list with pagination, search, role, and status
 *  filters. Includes a Realtime subscription that invalidates on user_updated
 *  events. Params are optional — mobile callers may invoke with no arguments
 *  and will receive the first page with default settings. */
export function useAdminUsers(params?: AdminUsersParams) {
  useRealtimeChannel({
    channel: "admin-users-updates",
    event: "user_updated",
    invalidateKey: adminKeys.users(),
  });

  const filters = {
    page: params?.page ?? 1,
    pageSize: params?.pageSize ?? 20,
    search: params?.search ?? "",
    role: params?.role ?? null,
    status: params?.status ?? null,
    sortBy: params?.sortBy ?? null,
    sortDir: params?.sortDir ?? null,
  };

  return useQuery({
    queryKey: adminKeys.users(filters),
    queryFn: async (): Promise<AdminUsersResponse> => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_admin_users", {
        p_page: filters.page,
        p_page_size: filters.pageSize,
        p_search: filters.search,
        p_role: filters.role ?? undefined,
        p_status: filters.status ?? undefined,
        p_sort_by: filters.sortBy ?? "created_at",
        p_sort_dir: filters.sortDir ?? "desc",
      });
      if (error) throw toAppError(error);

      const raw = data as unknown as {
        data: AdminUserRaw[];
        total: number;
        page: number;
        page_size: number;
        total_pages: number;
      };
      return {
        users: (raw.data ?? []).map((r) => toAdminUser(r, supabase)),
        total: raw.total,
        page: raw.page,
        pageSize: raw.page_size,
        totalPages: raw.total_pages,
      };
    },
    // S4-S01: FRESH tier (30s), not REALTIME (0ms). Realtime broadcast above is
    // the freshness source (invalidates on user_updated). staleTime is the
    // failsafe window when realtime is missed (channel reconnect in flight,
    // network blip). REALTIME (0ms) would cause double-invalidation: every
    // remount and window-focus refetches independently of realtime.
    staleTime: CACHE_TIERS.FRESH,
    placeholderData: (prev) => prev,
    meta: { errorHandler: (err: unknown) => console.error("[pareto/hooks] query error", err) },
  });
}
