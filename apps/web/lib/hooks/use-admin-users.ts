"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { toAppError } from "@repo/db/errors";
import { reportError } from "@/lib/observability";
import { adminUsersKeys } from "@repo/hooks";
import { sendPasswordResetEmailAction } from "@/lib/admin/server-actions";

// Re-export query hook and types so existing web imports keep working.
export { useAdminUsers, type AdminUser, type AdminUsersParams } from "@repo/hooks";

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
    // No client-side audit log: the RPC writes the audit row in the same
    // transaction as the role change.
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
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
    // No client-side audit log: the RPC writes the audit row in the same
    // transaction as the deactivation (migration 20260611130000).
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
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
    // No client-side audit log: the RPC writes the audit row in the same
    // transaction as the reactivation (migration 20260611130000).
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
    },
    onError: (err) => reportError(err),
  });
}

function useResetUserPassword() {
  return useMutation({
    mutationFn: async ({ email }: { userId: string; email: string }) => {
      const res = await sendPasswordResetEmailAction({ email });
      if (res.error || !res.data) {
        // Surface the stable error code so the dialog can render specific
        // copy for cannot_modify_admin vs generic failures.
        throw new Error(res.error ?? "internal_error");
      }
      return res.data;
    },
    // No client-side audit log: the Server Action writes the audit row
    // server-side so entity_id cannot be forged from DevTools.
    onError: (err) => reportError(err),
  });
}

export { useUpdateUserRole, useDeactivateUser, useReactivateUser, useResetUserPassword };
