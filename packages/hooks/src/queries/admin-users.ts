import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@repo/db/types";
import { toAppError } from "@repo/db/errors";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@repo/db/storage";
import type { PaginatedOffsetEnvelope } from "@repo/types";

import { adminUsersKeys } from "../query-keys/admin";
import { CACHE_TIERS } from "../query-config";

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
  updatedAt: string;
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

export interface AdminUsersParams {
  page?: number;
  pageSize?: number;
  search?: string;
  role?: string | null;
  status?: string | null;
  sortBy?: string | null;
  sortDir?: string | null;
}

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
    updatedAt: raw.updated_at,
    deactivatedAt: raw.deactivated_at,
    lastSignInAt: raw.last_sign_in_at,
    lastActiveAt: raw.last_active_at,
  };
}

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

      const raw = data as unknown as PaginatedOffsetEnvelope<AdminUserRaw>;
      return {
        users: (raw.data ?? []).map((r: AdminUserRaw) => toAdminUser(r, client)),
        total: raw.total ?? 0,
        page: raw.page ?? 0,
        pageSize: raw.page_size ?? 0,
        totalPages: raw.total_pages ?? 0,
      };
    },
    staleTime: CACHE_TIERS.FRESH,
    placeholderData: (prev) => prev,
  });
}
