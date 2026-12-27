"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { unwrapAction } from "@/lib/actions/types";
import { reportFailure } from "@/lib/errors/report-failure";
import { appSettingsKeys } from "@repo/hooks";
import { upsertAppSettingAction } from "@/lib/actions/app-settings";

export { useAppSettings } from "@repo/hooks";

export interface UpsertAppSettingParams {
  key: string;
  value: unknown;
  description?: string;
  valueType?: "string" | "integer" | "boolean" | "json";
  isPublic?: boolean;
  expectedUpdatedAt?: string;
}

function useUpsertAppSetting() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: UpsertAppSettingParams) => {
      const result = await upsertAppSettingAction(params);
      if (result.error?.code === "conflict") {
        await queryClient.invalidateQueries(
          { queryKey: appSettingsKeys.all },
          { throwOnError: true },
        );
      }
      return unwrapAction(result);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: appSettingsKeys.all }),
    onError: (err) => reportFailure("app-settings.upsert", err),
  });
}

export { useUpsertAppSetting };
