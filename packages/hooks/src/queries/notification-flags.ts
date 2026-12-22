import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@repo/db/types";
import { toAppError } from "@repo/db/errors";
import { NOTIFICATION_FLAG_KEYS } from "@repo/types";

import { CACHE_TIERS } from "../query-config";

export interface NotificationFlags {
  email_welcome_enabled: boolean;
}

const DEFAULT_FLAGS: NotificationFlags = {
  email_welcome_enabled: true,
};

export const NOTIFICATION_FLAGS_QUERY_KEY = ["app-settings", "notification-flags"] as const;

export function notificationFlagsQueryOptions(client: ParetoClient) {
  return queryOptions({
    queryKey: NOTIFICATION_FLAGS_QUERY_KEY,
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async (): Promise<NotificationFlags> => {
      const { data, error } = await client.rpc("get_notification_flags");
      if (error) throw toAppError(error);

      const raw = (data ?? {}) as Record<string, unknown>;
      const filtered: Partial<NotificationFlags> = {};
      for (const key of NOTIFICATION_FLAG_KEYS) {
        const value = raw[key];
        if (typeof value === "boolean") filtered[key] = value;
      }
      return { ...DEFAULT_FLAGS, ...filtered };
    },
  });
}
