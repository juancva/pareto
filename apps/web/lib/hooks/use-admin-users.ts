"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { toAppError } from "@repo/db/errors";
import { reportError } from "@/lib/observability";
import { adminUsersKeys } from "@repo/hooks";
import { sendPasswordResetEmailAction } from "@/lib/admin/server-actions";

export { useAdminUsers, type AdminUser } from "@repo/hooks";

interface UpdateRoleInput {
  userId: string;
  newRole: "admin" | "standard";
  expectedUpdatedAt: string;
}

function useUpdateUserRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ userId, newRole, expectedUpdatedAt }: UpdateRoleInput) => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("update_user_app_role", {
        p_user_id: userId,
        p_new_role: newRole,
        p_expected_updated_at: expectedUpdatedAt,
      });
      if (error) throw toAppError(error);
      return data as { id: string; app_role: string; updated_at: string };
    },
    onSettled: () => {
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
        throw new Error(res.error ?? "internal_error");
      }
      return res.data;
    },
    onError: (err) => reportError(err),
  });
}

export { useUpdateUserRole, useDeactivateUser, useReactivateUser, useResetUserPassword };
