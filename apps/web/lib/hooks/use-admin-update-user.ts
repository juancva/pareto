"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@pareto/db";
import { toAppError } from "@pareto/db/errors";
import { adminUsersKeys } from "@pareto/hooks";
import { reportError } from "@/lib/observability";
import { changeUserEmailAction } from "@/lib/admin/server-actions";

// Re-export for dialog convenience — consumers only need one import path.
export { useUpdateUserRole } from "@/lib/hooks/use-admin-users";

/* ------------------------------------------------------------------ */
/*  useAdminUpdateProfile                                               */
/* ------------------------------------------------------------------ */

interface UpdateProfileInput {
  userId: string;
  firstName: string;
  lastName: string;
  /** Storage path (e.g. `{userId}/avatar.webp`), or undefined to leave unchanged. */
  avatarUrl?: string;
  /** When true, sets avatar_url to NULL in the DB. */
  clearAvatar?: boolean;
}

/**
 * Admin updates another user's profile via `admin_update_user_profile` RPC.
 * Audit logging is server-side (inside the RPC, atomic with the UPDATE) so
 * it cannot be bypassed by closing the tab between the response and onSuccess.
 */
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
      });
      if (error) throw toAppError(error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
    },
    onError: (err) => reportError(err),
  });
}

/* ------------------------------------------------------------------ */
/*  useAdminUpdateEmail                                                 */
/* ------------------------------------------------------------------ */

interface UpdateEmailInput {
  userId: string;
  newEmail: string;
}

/**
 * Calls the changeUserEmailAction Server Action, which uses the service role
 * to update the user's email via auth.admin.updateUserById().
 */
export function useAdminUpdateEmail() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateEmailInput) => {
      const result = await changeUserEmailAction({
        userId: input.userId,
        newEmail: input.newEmail,
      });
      if (result.error) {
        const messages: Record<string, string> = {
          forbidden: "You don't have permission to change this user's email.",
          invalid_input: "Invalid email address.",
          cannot_modify_admin: "Cannot change another admin's email.",
          email_exists: "This email is already in use.",
          invalid_email: "Please enter a valid email address.",
          internal_error: "Something went wrong. Please try again.",
        };
        throw new Error(messages[result.error] ?? "Something went wrong.");
      }
      return result.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
    },
    onError: (err) => reportError(err),
  });
}
