"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { adminUsersQueryOptions, type AdminUsersParams } from "./queries/admin-users";

export function useAdminUsers(params?: AdminUsersParams) {
  return useQuery(adminUsersQueryOptions(createClient(), params));
}
