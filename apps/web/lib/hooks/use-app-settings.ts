"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { reportError } from "@/lib/observability";
import { appSettingsKeys } from "@blueprint/hooks";
import { upsertAppSettingAction } from "@/lib/actions/app-settings";

// Re-export query hooks and types so existing web imports keep working.
export { useAppSettings, usePublicAppSettings, type AppSetting } from "@blueprint/hooks";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface UpsertAppSettingParams {
  key: string;
  value: unknown;
  description?: string;
  valueType?: "string" | "integer" | "boolean" | "json";
  isPublic?: boolean;
}

/* ------------------------------------------------------------------ */
/*  Web-only mutation (calls Server Action — cannot move to packages)  */
/* ------------------------------------------------------------------ */

/** Creates or updates a global app setting. Platform admin only. */
function useUpsertAppSetting() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: UpsertAppSettingParams) => {
      const result = await upsertAppSettingAction(params);
      if (result.error) {
        throw new Error(result.error.message);
      }
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: appSettingsKeys.all });
    },
    onError: (err) => reportError(err),
  });
}

export { useUpsertAppSetting };
