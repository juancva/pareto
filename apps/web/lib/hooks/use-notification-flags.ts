"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { NOTIFICATION_FLAGS_QUERY_KEY, type NotificationFlags } from "@repo/hooks";
import type { NotificationFlagKey } from "@repo/types";
import { unwrapAction } from "@/lib/actions/types";
import { reportFailure } from "@/lib/errors/report-failure";
import { updateNotificationFlagAction } from "@/lib/actions/notification-flags";

const DEFAULT_FLAGS: NotificationFlags = {
  email_welcome_enabled: true,
};

interface ToggleArgs {
  key: NotificationFlagKey;
  value: boolean;
}

export function useToggleNotificationFlag() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (args: ToggleArgs) => unwrapAction(await updateNotificationFlagAction(args)),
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
      if (ctx?.previous) {
        queryClient.setQueryData(NOTIFICATION_FLAGS_QUERY_KEY, ctx.previous);
      }
      reportFailure("notification-flags.update", err);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: NOTIFICATION_FLAGS_QUERY_KEY });
    },
  });
}
