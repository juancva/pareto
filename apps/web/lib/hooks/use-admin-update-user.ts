"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@repo/db";
import { toAppError } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import { adminUsersKeys, savedUserSchema } from "@repo/hooks";
import { unwrapAction } from "@/lib/actions/types";
import { toast } from "@/components/ui/sonner";
import { reportFailure } from "@/lib/errors/report-failure";
import { changeUserEmailAction } from "@/lib/admin/server-actions";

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
      return parseReply(savedUserSchema, data, "admin_update_user_profile");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
    },
    onError: (err) => reportFailure("admin.update-profile", err),
  });
}

const oldAccessStillWorks = (newEmail: string) =>
  `The email changed to ${newEmail}, but the old password and open sessions may still work. Deactivate this user to keep them out of the app until this is fixed.`;

interface UpdateEmailInput {
  userId: string;
  newEmail: string;
  expectedUpdatedAt: string;
}

export function useAdminUpdateEmail() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateEmailInput) => unwrapAction(await changeUserEmailAction(input)),
    onSuccess: ({ oldAccessRemoved }, { newEmail }) => {
      if (!oldAccessRemoved) toast.warning(oldAccessStillWorks(newEmail), { duration: Infinity });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
    },
    onError: (err) => reportFailure("admin.update-email", err),
  });
}
