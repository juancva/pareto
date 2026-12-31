import { z } from "zod/v4";
import type { DbClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";
import { APP_ROLES } from "@repo/types/auth";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";
import { offsetPageOf } from "./page-schemas";
import { personSchema, toPerson } from "./person";

export const adminUsersKeys = {
  all: ["admin", "users"] as const,
  list: (filters: object) => [...adminUsersKeys.all, filters] as const,
};

const adminUserSchema = personSchema.extend({
  public_id: z.string(),
  app_role: z.enum(APP_ROLES),
  created_at: z.string(),
  updated_at: z.string(),
  last_sign_in_at: z.string().nullable(),
  last_active_at: z.string().nullable(),
});

const adminUserPageSchema = offsetPageOf(adminUserSchema);

export const savedUserSchema = z.object({ id: z.string(), updated_at: z.string() });

export const exportedUsersSchema = z.array(
  adminUserSchema.pick({
    first_name: true,
    last_name: true,
    email: true,
    app_role: true,
    is_active: true,
    last_active_at: true,
    last_sign_in_at: true,
    created_at: true,
  }),
);

export type ExportedUser = z.infer<typeof exportedUsersSchema>[number];

export const userStatusChangeSchema = z.object({
  status: z.enum(["ok", "no_change"]),
  user_id: z.string(),
});

export interface AdminUsersParams {
  page: number;
  pageSize: number;
  search: string;
  role: string | null;
  status: string | null;
  sortBy: string;
  sortDir: string;
}

function toAdminUser(raw: z.infer<typeof adminUserSchema>, client: DbClient) {
  return {
    ...toPerson(raw, client),
    publicId: raw.public_id,
    appRole: raw.app_role,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    lastSignInAt: raw.last_sign_in_at,
    lastActiveAt: raw.last_active_at,
  };
}

export type AdminUser = ReturnType<typeof toAdminUser>;

const toArgs = ({ page, pageSize, search, role, status, sortBy, sortDir }: AdminUsersParams) => ({
  p_page: page,
  p_page_size: pageSize,
  p_search: search,
  p_role: role ?? undefined,
  p_status: status ?? undefined,
  p_sort_by: sortBy,
  p_sort_dir: sortDir,
});

export function adminUsersQueryOptions(client: DbClient, params: AdminUsersParams) {
  return liveQueryOptions(client, {
    read: "get_admin_users",
    args: toArgs(params),
    queryKey: adminUsersKeys.list(params),
    staleTime: CACHE_TIERS.FRESH,
    keepPrevious: true,
    toData: (reply) => {
      const page = parseReply(adminUserPageSchema, reply, "get_admin_users");
      return {
        users: page.data.map((row) => toAdminUser(row, client)),
        total: page.total,
        totalPages: page.total_pages,
      };
    },
  });
}
