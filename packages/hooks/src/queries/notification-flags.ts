import { z } from "zod/v4";
import type { ParetoClient } from "@repo/db/types";
import { parseReply } from "@repo/db/parse-reply";
import type { NotificationFlagKey } from "@repo/types";

import { CACHE_TIERS } from "../query-config";
import { liveQueryOptions } from "../reads/live-query";

const notificationFlagsSchema = z.object({
  email_welcome_enabled: z.boolean().catch(true),
} satisfies Record<NotificationFlagKey, z.ZodType<boolean>>);

export type NotificationFlags = z.infer<typeof notificationFlagsSchema>;

export const NOTIFICATION_FLAGS_QUERY_KEY = ["app-settings", "notification-flags"] as const;

export function notificationFlagsQueryOptions(client: ParetoClient) {
  return liveQueryOptions(client, {
    read: "get_notification_flags",
    queryKey: NOTIFICATION_FLAGS_QUERY_KEY,
    staleTime: CACHE_TIERS.STABLE,
    toData: (reply): NotificationFlags =>
      parseReply(notificationFlagsSchema, reply ?? {}, "get_notification_flags"),
  });
}
