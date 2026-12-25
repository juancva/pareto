import { queryOptions } from "@tanstack/react-query";
import { z } from "zod/v4";
import type { ParetoClient } from "@repo/db/types";
import { toAppError } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import type { NotificationFlagKey } from "@repo/types";

import { CACHE_TIERS } from "../query-config";

const notificationFlagsSchema = z.object({
  email_welcome_enabled: z.boolean().catch(true),
} satisfies Record<NotificationFlagKey, z.ZodType<boolean>>);

export type NotificationFlags = z.infer<typeof notificationFlagsSchema>;

export const NOTIFICATION_FLAGS_QUERY_KEY = ["app-settings", "notification-flags"] as const;

export function notificationFlagsQueryOptions(client: ParetoClient) {
  return queryOptions({
    queryKey: NOTIFICATION_FLAGS_QUERY_KEY,
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async (): Promise<NotificationFlags> => {
      const { data, error } = await client.rpc("get_notification_flags");
      if (error) throw toAppError(error);
      return parseReply(notificationFlagsSchema, data ?? {}, "get_notification_flags");
    },
  });
}
