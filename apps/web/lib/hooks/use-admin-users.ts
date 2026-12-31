"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { callFunction, succeed } from "@repo/db/call-function";
import { AppError, toAppError, type AppErrorCode } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import {
  adminUsersKeys,
  appInvitationsKeys,
  exportedUsersSchema,
  savedUserSchema,
  userStatusChangeSchema,
  type AdminUsersParams,
} from "@repo/hooks";
import type { AppRole } from "@repo/types/auth";
import type { InviteToAppValues } from "@repo/validators";
import { toast } from "@/components/ui/sonner";
import { callAction } from "@/lib/actions/call-action";
import { usersCsv } from "@/lib/admin/users-csv";
import { changeUserEmailAction, sendPasswordResetEmailAction } from "@/lib/admin/server-actions";
import { downloadFile } from "@/lib/download-file";
import { reportFailure } from "@/lib/errors/report-failure";

const explainOnOwnAccount = (userId: string, code: AppErrorCode) => async (error: unknown) => {
  const failure = toAppError(error);
  if (failure.code !== "forbidden") throw failure;
  const { data } = await createClient().rpc("get_my_actor_id");
  throw data === userId ? new AppError(code, { cause: failure.cause }) : failure;
};

interface UserChange<Input, Reply> {
  mutationFn: (input: Input) => Promise<Reply>;
  onDone?: (reply: Reply, input: Input) => void;
}

function useUserChange<Input, Reply>(
  source: string,
  { mutationFn, onDone }: UserChange<Input, Reply>,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (reply, input) => onDone?.(reply, input),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
      queryClient.invalidateQueries({ queryKey: appInvitationsKeys.all });
    },
    onError: (error) => reportFailure(`admin.${source}`, error),
  });
}

interface VersionedChange {
  userId: string;
  expectedUpdatedAt: string;
}

interface ProfileUpdate extends VersionedChange {
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
  clearAvatar?: boolean;
}

export const useUpdateUserProfile = () =>
  useUserChange("update-profile", {
    mutationFn: async (input: ProfileUpdate) => {
      const reply = await succeed(
        createClient().rpc("admin_update_user_profile", {
          p_user_id: input.userId,
          p_first_name: input.firstName,
          p_last_name: input.lastName,
          p_avatar_url: input.avatarUrl,
          p_clear_avatar: input.clearAvatar ?? false,
          p_expected_updated_at: input.expectedUpdatedAt,
        }),
      );
      return parseReply(savedUserSchema, reply, "admin_update_user_profile");
    },
  });

const oldAccessStillWorks = (newEmail: string) =>
  `The email changed to ${newEmail}, but the old password and open sessions may still work. Deactivate this user to keep them out of the app until this is fixed.`;

export const useUpdateUserEmail = () =>
  useUserChange("update-email", {
    mutationFn: (input: VersionedChange & { newEmail: string }) =>
      callAction(() => changeUserEmailAction(input)),
    onDone: ({ oldAccessRemoved }, { newEmail }) => {
      if (!oldAccessRemoved) toast.warning(oldAccessStillWorks(newEmail), { duration: Infinity });
    },
  });

export const useUpdateUserRole = () =>
  useUserChange("update-role", {
    mutationFn: async (input: VersionedChange & { newRole: AppRole }) => {
      const reply = await succeed(
        createClient().rpc("update_user_app_role", {
          p_user_id: input.userId,
          p_new_role: input.newRole,
          p_expected_updated_at: input.expectedUpdatedAt,
        }),
      ).catch(explainOnOwnAccount(input.userId, "cannot_change_own_role"));
      return parseReply(savedUserSchema, reply, "update_user_app_role");
    },
  });

export const useInviteToApp = () =>
  useUserChange("invite", {
    mutationFn: ({ email, firstName, lastName, appRole, replaces }: InviteToAppValues) =>
      callFunction("send-app-invitation", {
        email,
        first_name: firstName.trim() || undefined,
        last_name: lastName.trim() || undefined,
        app_role: appRole,
        replaces,
      }),
  });

export const useWithdrawAppInvitation = () =>
  useUserChange("withdraw-invitation", {
    mutationFn: (invitationId: string) =>
      succeed(createClient().rpc("withdraw_app_invitation", { p_invitation_id: invitationId })),
  });

export const useDeactivateUser = () =>
  useUserChange("deactivate-user", {
    mutationFn: async (userId: string) => {
      const reply = await succeed(
        createClient().rpc("deactivate_user", { p_user_id: userId }),
      ).catch(explainOnOwnAccount(userId, "cannot_deactivate_self"));
      return parseReply(userStatusChangeSchema, reply, "deactivate_user");
    },
  });

export const useReactivateUser = () =>
  useUserChange("reactivate-user", {
    mutationFn: async (userId: string) => {
      const reply = await succeed(createClient().rpc("reactivate_user", { p_user_id: userId }));
      return parseReply(userStatusChangeSchema, reply, "reactivate_user");
    },
  });

export const useResetUserPassword = () =>
  useMutation({
    mutationFn: (userId: string) => callAction(() => sendPasswordResetEmailAction({ userId })),
    onError: (error) => reportFailure("admin.reset-password", error),
  });

export const useExportUsers = () =>
  useMutation({
    mutationFn: async ({ search, role, status }: AdminUsersParams) => {
      const reply = await succeed(
        createClient().rpc("export_admin_users", {
          p_search: search,
          p_role: role ?? undefined,
          p_status: status ?? undefined,
        }),
      );
      const users = parseReply(exportedUsersSchema, reply, "export_admin_users");
      const day = new Date().toISOString().slice(0, 10);
      downloadFile(`users-${day}.csv`, usersCsv(users));
    },
    onError: (error) => reportFailure("admin.export-users", error),
  });
