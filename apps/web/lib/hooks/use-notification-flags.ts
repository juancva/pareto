"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { NOTIFICATION_FLAGS_QUERY_KEY, type NotificationFlags } from "@repo/hooks";
import type { NotificationFlagKey } from "@repo/types";
import { reportError } from "@/lib/observability";
import { updateNotificationFlagAction } from "@/lib/actions/notification-flags";

// Read-path hook moved to @repo/hooks (useNotificationFlags).
// Only the mutation wrapper lives here (it calls a Server Action).

const DEFAULT_FLAGS: NotificationFlags = {
  email_welcome_enabled: true,
};

interface ToggleArgs {
  key: NotificationFlagKey;
  value: boolean;
}

/**
 * Mutation: toggle a notification flag with optimistic UI.
 *
 * On error, rolls back the optimistic update and surfaces the error message
 * so the caller can show a toast. Realtime broadcast confirms the change in
 * other admin sessions.
 */
export function useToggleNotificationFlag() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ key, value }: ToggleArgs) => {
      const result = await updateNotificationFlagAction({ key, value });
      if (result.error) throw new Error(result.error.message);
      return result;
    },
    onMutate: async ({ key, value }) => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATION_FLAGS_QUERY_KEY });
      const previous = queryClient.getQueryData<NotificationFlags>(NOTIFICATION_FLAGS_QUERY_KEY);
      queryClient.setQueryData<NotificationFlags>(NOTIFICATION_FLAGS_QUERY_KEY, (current) => ({
        ...(current ?? DEFAULT_FLAGS),
        [key]: value,
      }));
      return { previous };
    },
    onError: (err, _args, ctx) => {
      // A concurrent Realtime update could have arrived between onMutate and
      // here; the rollback may briefly overwrite a fresh value. onSettled's
      // invalidate refetches and converges within one tick, so the flicker is
      // bounded. Don't remove onSettled.
      if (ctx?.previous) {
        queryClient.setQueryData(NOTIFICATION_FLAGS_QUERY_KEY, ctx.previous);
      }
      reportError(err);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: NOTIFICATION_FLAGS_QUERY_KEY });
    },
  });
}
