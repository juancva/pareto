"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { AppError, toAppError, type AppErrorCode } from "@repo/db/errors";
import { unwrapAction } from "@/lib/actions/types";
import { reportFailure } from "@/lib/errors/report-failure";
import { parseReply } from "@repo/db/parse-reply";
import type { AppRole } from "@repo/types/auth";
import { adminUsersKeys, savedUserSchema, userStatusChangeSchema } from "@repo/hooks";
import { sendPasswordResetEmailAction } from "@/lib/admin/server-actions";

export { useAdminUsers, type AdminUser } from "@repo/hooks";

async function refusalOf(error: unknown, userId: string, onOwnAccount: AppErrorCode) {
  const failure = toAppError(error);
  if (failure.code !== "forbidden") return failure;
  const { data } = await createClient().auth.getClaims();
  return data?.claims.sub === userId ? new AppError(onOwnAccount, { cause: error }) : failure;
}

interface UpdateRoleInput {
  userId: string;
  newRole: AppRole;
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
      if (error) throw await refusalOf(error, userId, "cannot_change_own_role");
      return parseReply(savedUserSchema, data, "update_user_app_role");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
    },
    onError: (err) => reportFailure("admin.update-role", err),
  });
}

function useDeactivateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("deactivate_user", {
        p_user_id: userId,
      });
      if (error) throw await refusalOf(error, userId, "cannot_deactivate_self");
      return parseReply(userStatusChangeSchema, data, "deactivate_user");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
    },
    onError: (err) => reportFailure("admin.deactivate-user", err),
  });
}

function useReactivateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string) => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("reactivate_user", {
        p_user_id: userId,
      });
      if (error) throw toAppError(error);
      return parseReply(userStatusChangeSchema, data, "reactivate_user");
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
