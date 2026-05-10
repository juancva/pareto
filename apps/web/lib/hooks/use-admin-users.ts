"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@pareto/db";
import { toAppError } from "@pareto/db/errors";
import { env } from "@/lib/env";
import { reportError } from "@/lib/observability";
import { adminKeys } from "@pareto/hooks";
import { logAdminAction } from "@/lib/admin/server-actions";
import { AUDIT_ACTIONS, ENTITY_TYPES } from "@/lib/audit/types";

// Re-export query hook and types so existing web imports keep working.
export { useAdminUsers, type AdminUser, type AdminUsersParams } from "@pareto/hooks";
import type { AdminUsersResponse } from "@pareto/hooks";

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

type AdminMutationStatus = { status: "ok" | "no_change"; user_id: string };

function useDeactivateUser() {
  const queryClient = useQueryClient();

  return useMutation<AdminMutationStatus, Error, string>({
    mutationFn: async (userId: string) => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("deactivate_user", {
        p_user_id: userId,
      });
      if (error) throw toAppError(error);
      return data as unknown as AdminMutationStatus;
    },
    onSuccess: (data, userId) => {
      queryClient.invalidateQueries({ queryKey: adminKeys.users() });
      // Skip audit on no-op (stale UI click on an already-deactivated user).
      if (data?.status === "ok") {
        void logAdminAction({
          action: AUDIT_ACTIONS.USER_DEACTIVATED,
          entityType: ENTITY_TYPES.USER,
          entityId: userId,
        });
      }
    },
    onError: (err) => reportError(err),
  });
}

function useReactivateUser() {
  const queryClient = useQueryClient();

  return useMutation<AdminMutationStatus, Error, string>({
    mutationFn: async (userId: string) => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("reactivate_user", {
        p_user_id: userId,
      });
      if (error) throw toAppError(error);
      return data as unknown as AdminMutationStatus;
    },
    onSuccess: (data, userId) => {
      queryClient.invalidateQueries({ queryKey: adminKeys.users() });
      if (data?.status === "ok") {
        void logAdminAction({
          action: AUDIT_ACTIONS.USER_REACTIVATED,
          entityType: ENTITY_TYPES.USER,
          entityId: userId,
        });
      }
    },
    onError: (err) => reportError(err),
  });
}

function useResetUserPassword() {
  return useMutation({
    mutationFn: async ({ userId, email }: { userId: string; email: string }) => {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/update-password`,
      });
      if (error) throw error;
      return { userId, email };
    },
    onSuccess: ({ userId }) => {
      void logAdminAction({
        action: AUDIT_ACTIONS.USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN,
        entityType: ENTITY_TYPES.USER,
        entityId: userId,
      });
    },
    onError: (err) => reportError(err),
  });
}

export {
  useUpdateUserRole,
  useDeactivateUser,
  useReactivateUser,
  useResetUserPassword,
};
