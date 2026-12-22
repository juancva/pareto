"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { reportError } from "@/lib/observability";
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

export class AppSettingConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AppSettingConflictError";
  }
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
        throw new AppSettingConflictError(result.error.message);
      }
      if (result.error) {
        throw new Error(result.error.message);
      }
      return result;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: appSettingsKeys.all }),
    onError: (err) => reportError(err),
  });
}

export { useUpsertAppSetting };
