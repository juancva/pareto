"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@blueprint/db";
import { toAppError } from "@blueprint/db/errors";
import { reportError } from "@/lib/observability";
import { adminKeys } from "@blueprint/hooks";
import { CACHE_TIERS } from "@blueprint/hooks";
import { useRealtimeChannel } from "@blueprint/hooks";
import { logAdminAction } from "@/lib/admin/server-actions";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";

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
  deactivated_at: string | null;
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
}

interface AdminUsersResponse {
  users: AdminUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface AdminUsersParams {
  page: number;
  pageSize: number;
  search: string;
  role: string | null;
  status: string | null;
  sortBy?: string | null;
  sortDir?: string | null;
}

/* ------------------------------------------------------------------ */
/*  Mapping                                                            */
/* ------------------------------------------------------------------ */

function toAdminUser(raw: AdminUserRaw): AdminUser {
  return {
    id: raw.id,
    email: raw.email,
    firstName: raw.first_name,
    lastName: raw.last_name,
    avatarUrl: raw.avatar_url,
    appRole: raw.app_role,
    orgRole: raw.org_role,
    isActive: raw.is_active,
    createdAt: raw.created_at,
    deactivatedAt: raw.deactivated_at,
  };
}

/* ------------------------------------------------------------------ */
/*  Queries                                                            */
/* ------------------------------------------------------------------ */

function useAdminUsers(params: AdminUsersParams) {
  useRealtimeChannel({
    channel: "admin-users-updates",
    event: "user_updated",
    invalidateKey: adminKeys.users(),
  });

  const filters = {
    page: params.page,
    pageSize: params.pageSize,
    search: params.search,
    role: params.role,
    status: params.status,
    sortBy: params.sortBy ?? null,
    sortDir: params.sortDir ?? null,
  };

  return useQuery({
    queryKey: adminKeys.users(filters),
    queryFn: async (): Promise<AdminUsersResponse> => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_admin_users", {
        p_page: params.page,
        p_page_size: params.pageSize,
        p_search: params.search,
        p_role: params.role ?? undefined,
        p_status: params.status ?? undefined,
        p_sort_by: params.sortBy ?? "created_at",
        p_sort_dir: params.sortDir ?? "desc",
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
        users: (raw.data ?? []).map(toAdminUser),
        total: raw.total,
        page: raw.page,
        pageSize: raw.page_size,
        totalPages: raw.total_pages,
      };
    },
    staleTime: CACHE_TIERS.STABLE,
    placeholderData: (prev) => prev,
    meta: { errorHandler: reportError },
  });
}

/* ------------------------------------------------------------------ */
/*  Mutations                                                          */
/* ------------------------------------------------------------------ */

function useUpdateUserRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ userId, newRole }: { userId: string; newRole: "admin" | "standard" }) => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("update_user_app_role", {
        p_user_id: userId,
        p_new_role: newRole,
      });
      if (error) throw toAppError(error);
      return data as { id: string; app_role: string };
    },
    onSuccess: (_data, variables) => {
      const allCached = queryClient.getQueriesData<AdminUsersResponse>({
        queryKey: adminKeys.users(),
      });
      const prev = allCached
        .flatMap(([, d]) => d?.users ?? [])
        .find((u) => u.id === variables.userId);
      queryClient.invalidateQueries({ queryKey: adminKeys.users() });
      void logAdminAction({
        action: AUDIT_ACTIONS.ROLE_CHANGED,
        entityType: ENTITY_TYPES.USER,
        entityId: variables.userId,
        beforeData: prev ? { app_role: prev.appRole } : undefined,
        afterData: { app_role: variables.newRole },
      });
    },
    onError: (err) => reportError(err),
  });
}

function useDeactivateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      const supabase = createClient();
      const { error } = await supabase.rpc("deactivate_user", {
        p_user_id: userId,
      });
      if (error) throw toAppError(error);
    },
    onSuccess: (_data, userId) => {
      queryClient.invalidateQueries({ queryKey: adminKeys.users() });
      void logAdminAction({
        action: AUDIT_ACTIONS.USER_DEACTIVATED,
        entityType: ENTITY_TYPES.USER,
        entityId: userId,
      });
    },
    onError: (err) => reportError(err),
  });
}

function useReactivateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      const supabase = createClient();
      const { error } = await supabase.rpc("reactivate_user", {
        p_user_id: userId,
      });
      if (error) throw toAppError(error);
    },
    onSuccess: (_data, userId) => {
      queryClient.invalidateQueries({ queryKey: adminKeys.users() });
      void logAdminAction({
        action: AUDIT_ACTIONS.USER_REACTIVATED,
        entityType: ENTITY_TYPES.USER,
        entityId: userId,
      });
    },
    onError: (err) => reportError(err),
  });
}

export { useAdminUsers, useUpdateUserRole, useDeactivateUser, useReactivateUser };
