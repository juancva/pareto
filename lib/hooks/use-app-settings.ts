"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { toAppError } from "@/lib/supabase/errors";
import { appSettingsKeys } from "@/lib/query-keys/app-settings";
import { CACHE_TIERS } from "@/lib/query-config";
import type { Database } from "@/types/database.types";

type AppSettingRow = Database["public"]["Tables"]["app_settings"]["Row"];

/** Fetches global app settings. */
function useAppSettings() {
  return useQuery({
    queryKey: appSettingsKeys.all,
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_app_settings");
      if (error) throw toAppError(error);
      return (data ?? []) as AppSettingRow[];
    },
  });
}

interface UpsertAppSettingParams {
  key: string;
  value: unknown;
  description?: string;
}

/** Creates or updates a global app setting. Platform admin only. */
function useUpsertAppSetting() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ key, value, description }: UpsertAppSettingParams) => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("upsert_app_setting", {
        p_key: key,
        p_value: value as Database["public"]["Tables"]["app_settings"]["Row"]["value"],
        p_description: description ?? null,
      });
      if (error) throw toAppError(error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: appSettingsKeys.all });
    },
  });
}

export { useAppSettings, useUpsertAppSetting };
export type { UpsertAppSettingParams };
