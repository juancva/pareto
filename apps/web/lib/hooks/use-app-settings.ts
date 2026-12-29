"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { unwrapAction } from "@/lib/actions/types";
import { reportFailure } from "@/lib/errors/report-failure";
import { appSettingsKeys, readLatestOnConflict } from "@repo/hooks";
import { updateAppSettingAction, type AppSettingUpdate } from "@/lib/settings/server-actions";

export function useUpdateAppSetting() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (update: AppSettingUpdate) =>
      readLatestOnConflict(queryClient, appSettingsKeys.all, async () =>
        unwrapAction(await updateAppSettingAction(update)),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: appSettingsKeys.all }),
    onError: (err) => reportFailure("app-settings.update", err),
  });
}
