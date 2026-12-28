import type { DbClient } from "@repo/db/types";
import type { Json } from "@repo/types";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";

export const appSettingsKeys = {
  all: ["app-settings"] as const,
};

export interface AppSetting {
  key: string;
  value: Json;
  description: string | null;
  updatedAt: string;
}

export function appSettingsQueryOptions(client: DbClient) {
  return liveQueryOptions(client, {
    read: "get_app_settings",
    queryKey: appSettingsKeys.all,
    staleTime: CACHE_TIERS.STABLE,
    toData: (reply): AppSetting[] =>
      (reply ?? []).map(({ key, value, description, updated_at }) => ({
        key,
        value,
        description,
        updatedAt: updated_at,
      })),
  });
}
