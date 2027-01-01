import type { DbClient } from "@repo/db/types";
import type { Database } from "@repo/types/database";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";

export const appSettingsKeys = {
  all: ["app-settings"] as const,
};

type RawAppSetting = Database["public"]["Functions"]["get_app_settings"]["Returns"][number];

export function toAppSetting({ key, value, description, updated_at }: RawAppSetting) {
  return { key, value, description, updatedAt: updated_at };
}

export type AppSetting = ReturnType<typeof toAppSetting>;

export function appSettingsQueryOptions(client: DbClient) {
  return liveQueryOptions(client, {
    read: "get_app_settings",
    queryKey: appSettingsKeys.all,
    staleTime: CACHE_TIERS.STABLE,
    toData: (reply) => (reply ?? []).map(toAppSetting),
  });
}
