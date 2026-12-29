"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { callAction } from "@/lib/actions/call-action";
import { reportFailure } from "@/lib/errors/report-failure";
import { appSettingsKeys, saveVersioned } from "@repo/hooks";
import { updateAppSettingAction, type AppSettingUpdate } from "@/lib/settings/server-actions";

export function useUpdateAppSetting() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (update: AppSettingUpdate) =>
      saveVersioned(queryClient, {
        queryKey: appSettingsKeys.all,
        idField: "key",
        expectedUpdatedAt: update.expectedUpdatedAt,
        save: () => callAction(() => updateAppSettingAction(update)),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: appSettingsKeys.all }),
    onError: (err) => reportFailure("app-settings.update", err),
  });
}
