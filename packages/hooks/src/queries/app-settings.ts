// Server-safe module (no "use client"): types + queryOptions factories.
import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@pareto/db/types";
import { toAppError } from "@pareto/db/errors";
import type { Database } from "@pareto/types";

import { appSettingsKeys } from "../query-keys/app-settings";
import { CACHE_TIERS } from "../query-config";

/** Narrow type matching actual RPC return (audit fields excluded). */
export interface AppSetting {
  key: string;
  value: Database["public"]["Tables"]["app_settings"]["Row"]["value"];
  description: string | null;
}

/** All app settings (admin-only). */
export function appSettingsQueryOptions(client: ParetoClient) {
  return queryOptions({
    queryKey: appSettingsKeys.all,
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async (): Promise<AppSetting[]> => {
      const { data, error } = await client.rpc("get_app_settings");
      if (error) throw toAppError(error);
      return (data ?? []) as AppSetting[];
    },
  });
}

/** Public app settings (available to anonymous users). */
export function publicAppSettingsQueryOptions(client: ParetoClient) {
  return queryOptions({
    queryKey: appSettingsKeys.public,
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async (): Promise<AppSetting[]> => {
      const { data, error } = await client.rpc("get_public_app_settings");
      if (error) throw toAppError(error);
      return (data ?? []) as AppSetting[];
    },
  });
}
