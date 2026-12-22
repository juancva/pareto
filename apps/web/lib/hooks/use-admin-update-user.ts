"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { toAppError } from "@repo/db/errors";
import { adminUsersKeys } from "@repo/hooks";
import { reportError } from "@/lib/observability";
import { changeUserEmailAction } from "@/lib/admin/server-actions";
import { adminActionErrorMessage } from "@/lib/admin/errors";

interface UpdateProfileInput {
  userId: string;
  expectedUpdatedAt: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
  clearAvatar?: boolean;
}

export function useAdminUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateProfileInput) => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("admin_update_user_profile", {
        p_user_id: input.userId,
        p_first_name: input.firstName,
        p_last_name: input.lastName,
        p_avatar_url: input.avatarUrl,
        p_clear_avatar: input.clearAvatar ?? false,
        p_expected_updated_at: input.expectedUpdatedAt,
      });
      if (error) throw toAppError(error);
      return data as { id: string; updated_at: string };
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
    },
    onError: (err) => reportError(err),
  });
}

interface UpdateEmailInput {
  userId: string;
  newEmail: string;
}

export function useAdminUpdateEmail() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateEmailInput) => {
      const result = await changeUserEmailAction({
        userId: input.userId,
        newEmail: input.newEmail,
      });
      if (result.error) {
        throw new Error(adminActionErrorMessage(result.error));
      }
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
    },
    onError: (err) => reportError(err),
  });
}
