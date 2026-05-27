"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@pareto/db";

import { adminUsersKeys } from "./query-keys/admin";
import { useRealtimeChannel } from "./use-realtime-channel";
import { adminUsersQueryOptions, type AdminUsersParams } from "./queries/admin-users";

/** Fetches the admin users list with pagination, search, role, and status
 *  filters. Includes a Realtime subscription that invalidates on user_updated
 *  events. Params are optional — mobile callers may invoke with no arguments
 *  and will receive the first page with default settings. The DTO types
 *  (AdminUser, AdminUsersResponse) are exported from ./queries/admin-users. */
export function useAdminUsers(params?: AdminUsersParams) {
  useRealtimeChannel({
    channel: "admin-users-updates",
    event: "user_updated",
    invalidateKey: adminUsersKeys.all,
  });

  return useQuery(adminUsersQueryOptions(createClient(), params));
}
