"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { appSettingsKeys } from "@/lib/query-keys/app-settings";
import { CACHE_TIERS } from "@/lib/query-config";
import type { Database } from "@/types/database.types";

type AppSettingRow = Database["public"]["Tables"]["app_settings"]["Row"];

/** Fetches global + tenant-scoped app settings. */
function useAppSettings() {
  const supabase = createClient();

  return useQuery({
    queryKey: appSettingsKeys.all,
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_app_settings");
      if (error) throw error;
      return (data ?? []) as AppSettingRow[];
    },
  });
}

interface UpsertAppSettingParams {
  key: string;
  value: unknown;
}

/** Creates or updates a tenant-scoped app setting. Admin only. */
function useUpsertAppSetting() {
  const supabase = createClient();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ key, value }: UpsertAppSettingParams) => {
      const { data, error } = await supabase.rpc("upsert_app_setting", {
        p_key: key,
        p_value: value as Database["public"]["Tables"]["app_settings"]["Row"]["value"],
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: appSettingsKeys.all });
    },
  });
}

export { useAppSettings, useUpsertAppSetting };
export type { UpsertAppSettingParams };
