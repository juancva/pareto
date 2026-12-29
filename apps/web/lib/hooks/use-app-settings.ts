"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { unwrapAction } from "@/lib/actions/types";
import { reportFailure } from "@/lib/errors/report-failure";
import { appSettingsKeys } from "@repo/hooks";
import { updateAppSettingAction } from "@/lib/settings/server-actions";

interface UpsertAppSettingParams {
  key: string;
  value: unknown;
  expectedUpdatedAt?: string;
}

export function useUpsertAppSetting() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: UpsertAppSettingParams) => {
      const result = await updateAppSettingAction(params);
      if (result.error?.code === "conflict") {
        await queryClient.invalidateQueries(
          { queryKey: appSettingsKeys.all },
          { throwOnError: true },
        );
      }
      return unwrapAction(result);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: appSettingsKeys.all }),
    onError: (err) => reportFailure("app-settings.update", err),
  });
}
