"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@blueprint/db";
import { toAppError } from "@blueprint/db/errors";
import { reportError } from "@/lib/observability";
import { adminKeys } from "@blueprint/hooks";
import { logAdminAction } from "@/lib/admin/server-actions";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";

// Re-export query hook and types so existing web imports keep working.
export { useAdminUsers, type AdminUser, type AdminUsersParams } from "@blueprint/hooks";
import type { AdminUser } from "@blueprint/hooks";

/* ------------------------------------------------------------------ */
/*  Types (internal)                                                   */
/* ------------------------------------------------------------------ */

interface AdminUsersResponse {
  users: AdminUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/* ------------------------------------------------------------------ */
/*  Web-only mutations (call Server Actions — cannot move to packages) */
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

export { useUpdateUserRole, useDeactivateUser, useReactivateUser };
