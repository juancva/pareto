import { z } from "zod/v4";
import type { ParetoClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";
import { getPublicStorageUrl, STORAGE_BUCKETS } from "@repo/db/storage";
import { APP_ROLES, type AppRole } from "@repo/types/auth";

import { adminUsersKeys } from "../query-keys/admin";
import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";
import { offsetPageOf } from "./page-schemas";

const adminUserSchema = z.object({
  id: z.string(),
  public_id: z.string().nullable(),
  email: z.string(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  avatar_url: z.string().nullable(),
  app_role: z.enum(APP_ROLES),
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
  publicId: string | null;
  email: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  appRole: AppRole;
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
    publicId: raw.public_id,
    email: raw.email,
    firstName: raw.first_name,
    lastName: raw.last_name,
    avatarUrl: raw.avatar_url
      ? getPublicStorageUrl(client, STORAGE_BUCKETS.AVATARS, raw.avatar_url, raw.updated_at)
      : null,
    appRole: raw.app_role,
    isActive: raw.is_active,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    deactivatedAt: raw.deactivated_at,
    lastSignInAt: raw.last_sign_in_at,
    lastActiveAt: raw.last_active_at,
  };
}

const toArgs = ({ page, pageSize, search, role, status, sortBy, sortDir }: AdminUsersParams) => ({
  p_page: page,
  p_page_size: pageSize,
  p_search: search,
  p_role: role ?? undefined,
  p_status: status ?? undefined,
  p_sort_by: sortBy ?? "created_at",
  p_sort_dir: sortDir ?? "desc",
});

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

  return liveQueryOptions(client, {
    read: "get_admin_users",
    args: toArgs(filters),
    queryKey: adminUsersKeys.list(filters),
    staleTime: CACHE_TIERS.FRESH,
    keepPrevious: true,
    toData: (reply): AdminUsersResponse => {
      const page = parseReply(adminUserPageSchema, reply, "get_admin_users");
      return {
        users: page.data.map((row) => toAdminUser(row, client)),
        total: page.total,
        page: page.page,
        pageSize: page.page_size,
        totalPages: page.total_pages,
      };
    },
  });
}
