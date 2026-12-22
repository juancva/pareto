"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { toAppError } from "@repo/db/errors";
import { unwrapAction } from "@/lib/actions/types";
import { reportFailure } from "@/lib/errors/report-failure";
import { adminUsersKeys } from "@repo/hooks";
import { sendPasswordResetEmailAction } from "@/lib/admin/server-actions";

export { useAdminUsers, type AdminUser } from "@repo/hooks";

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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
    },
    onError: (err) => reportFailure("admin.update-role", err),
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
    onError: (err) => reportFailure("admin.deactivate-user", err),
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
    onError: (err) => reportFailure("admin.reactivate-user", err),
  });
}

function useResetUserPassword() {
  return useMutation({
    mutationFn: async ({ email }: { userId: string; email: string }) =>
      unwrapAction(await sendPasswordResetEmailAction({ email })),
    onError: (err) => reportFailure("admin.reset-password", err),
  });
}

export { useUpdateUserRole, useDeactivateUser, useReactivateUser, useResetUserPassword };
