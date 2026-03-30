"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { toAppError } from "@/lib/supabase/errors";
import { reportError } from "@/lib/observability";
import { appSettingsKeys } from "@/lib/query-keys/app-settings";
import { CACHE_TIERS } from "@/lib/query-config";
import { useRealtimeAppSettings } from "@/lib/hooks/use-realtime-app-settings";
import type { Database } from "@/types/database.types";

/** Narrow type matching actual RPC return (audit fields excluded). */
interface AppSetting {
  key: string;
  value: Database["public"]["Tables"]["app_settings"]["Row"]["value"];
  description: string | null;
}

function useAppSettings() {
  useRealtimeAppSettings();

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
    mutationFn: async ({
      key,
      value,
      description,
      valueType,
      isPublic,
    }: UpsertAppSettingParams) => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("upsert_app_setting", {
        p_key: key,
        p_value: value as Database["public"]["Tables"]["app_settings"]["Row"]["value"],
        p_description: description ?? null,
        p_value_type: valueType ?? "string",
        p_is_public: isPublic ?? false,
      });
      if (error) throw toAppError(error);
      return data;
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
