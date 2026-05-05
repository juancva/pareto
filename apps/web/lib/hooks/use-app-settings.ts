"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@blueprint/db";
import { toAppError } from "@blueprint/db/errors";
import { reportError } from "@/lib/observability";
import { appSettingsKeys } from "@blueprint/hooks";
import { CACHE_TIERS } from "@blueprint/hooks";
import { useRealtimeChannel } from "@blueprint/hooks";
import { upsertAppSettingAction } from "@/lib/actions/app-settings";
import type { Database } from "@blueprint/types";

/** Narrow type matching actual RPC return (audit fields excluded). */
interface AppSetting {
  key: string;
  value: Database["public"]["Tables"]["app_settings"]["Row"]["value"];
  description: string | null;
}

function useAppSettings() {
  useRealtimeChannel({
    channel: "app-settings-updates",
    event: "settings_changed",
    invalidateKey: appSettingsKeys.all,
  });

  return useQuery({
    queryKey: appSettingsKeys.all,
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_app_settings");
      if (error) throw toAppError(error);
      return (data ?? []) as AppSetting[];
    },
  });
}

interface UpsertAppSettingParams {
  key: string;
  value: unknown;
  description?: string;
  valueType?: "string" | "integer" | "boolean" | "json";
  isPublic?: boolean;
}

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

/** Fetches public app settings. Available to all users including anonymous. */
function usePublicAppSettings() {
  return useQuery({
    queryKey: appSettingsKeys.public,
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_public_app_settings");
      if (error) throw toAppError(error);
      return (data ?? []) as AppSetting[];
    },
  });
}

export { useAppSettings, usePublicAppSettings, useUpsertAppSetting };
export type { AppSetting, UpsertAppSettingParams };
