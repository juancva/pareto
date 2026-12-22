import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@repo/db/types";
import { toAppError } from "@repo/db/errors";
import type { Database } from "@repo/types";

import { appSettingsKeys } from "../query-keys/app-settings";
import { CACHE_TIERS } from "../query-config";

export interface AppSetting {
  key: string;
  value: Database["public"]["Tables"]["app_settings"]["Row"]["value"];
  description: string | null;
  updatedAt: string;
}

export function appSettingsQueryOptions(client: ParetoClient) {
  return queryOptions({
    queryKey: appSettingsKeys.all,
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async (): Promise<AppSetting[]> => {
      const { data, error } = await client.rpc("get_app_settings");
      if (error) throw toAppError(error);
      return (data ?? []).map(({ key, value, description, updated_at }) => ({
        key,
        value: value as AppSetting["value"],
        description,
        updatedAt: updated_at,
      }));
    },
  });
}
