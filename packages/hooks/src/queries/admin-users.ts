import { queryOptions } from "@tanstack/react-query";
import { z } from "zod/v4";
import type { ParetoClient } from "@repo/db/types";
import { toAppError } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@repo/db/storage";
import { APP_ROLES, ORG_ROLES, type AppRole, type OrgRole } from "@repo/types/auth";

import { adminUsersKeys } from "../query-keys/admin";
import { CACHE_TIERS } from "../query-config";
import { offsetPageOf } from "./page-schemas";

const adminUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  avatar_url: z.string().nullable(),
  app_role: z.enum(APP_ROLES),
  org_role: z.enum(ORG_ROLES),
  is_active: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
  deactivated_at: z.string().nullable(),
  last_sign_in_at: z.string().nullable(),
  last_active_at: z.string().nullable(),
});

const adminUserPageSchema = offsetPageOf(adminUserSchema);

export const savedUserSchema = z.object({ id: z.string(), updated_at: z.string() });

export const userStatusChangeSchema = z.object({
  status: z.enum(["ok", "no_change"]),
  user_id: z.string(),
});

export interface AdminUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  appRole: AppRole;
  orgRole: OrgRole;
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

function toAdminUser(raw: z.infer<typeof adminUserSchema>, client: ParetoClient): AdminUser {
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

      const page = parseReply(adminUserPageSchema, data, "get_admin_users");
      return {
        users: page.data.map((row) => toAdminUser(row, client)),
        total: page.total,
        page: page.page,
        pageSize: page.page_size,
        totalPages: page.total_pages,
      };
    },
    staleTime: CACHE_TIERS.FRESH,
    placeholderData: (prev) => prev,
  });
}
