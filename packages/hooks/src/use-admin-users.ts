"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { adminUsersKeys } from "./query-keys/admin";
import { useRealtimeChannel } from "./use-realtime-channel";
import { adminUsersQueryOptions, type AdminUsersParams } from "./queries/admin-users";

export function useAdminUsers(params?: AdminUsersParams) {
  useRealtimeChannel({
    channel: "admin-users-updates",
    event: "user_updated",
    invalidateKey: adminUsersKeys.all,
  });

  return useQuery(adminUsersQueryOptions(createClient(), params));
}
