// Server-safe module (no "use client"): types + constants + queryOptions factory.
import { queryOptions } from "@tanstack/react-query";
import type { ParetoClient } from "@pareto/db/types";
import { toAppError } from "@pareto/db/errors";

import { CACHE_TIERS } from "../query-config";

/**
 * Mirrors the seeded keys in the migration. Forks adding a new flag must:
 *   1. Seed the row in app_settings (migration)
 *   2. Add the key to update_notification_flag() whitelist (migration)
 *   3. Add the key to apps/web/lib/notifications/flag-keys.ts (web SSoT for Server Actions)
 *   4. Add the key here
 *   5. Add a property to NotificationFlags below
 *   6. Add the toggle to the Notifications tab UI
 *   7. Map the corresponding email template in supabase/functions/send-email/index.ts
 */
export const NOTIFICATION_FLAG_KEYS = ["email_welcome_enabled"] as const;
export type NotificationFlagKey = (typeof NOTIFICATION_FLAG_KEYS)[number];

export interface NotificationFlags {
  email_welcome_enabled: boolean;
}

const DEFAULT_FLAGS: NotificationFlags = {
  email_welcome_enabled: true,
};

/** TanStack Query key. Re-uses the app-settings root so any cross-cutting
 *  invalidation (settings_changed broadcast) catches both queries. */
export const NOTIFICATION_FLAGS_QUERY_KEY = ["app-settings", "notification-flags"] as const;

/** Reads admin notification flags. Same key + same merge logic shared by the
 *  client hook and any server prefetch. */
export function notificationFlagsQueryOptions(client: ParetoClient) {
  return queryOptions({
    queryKey: NOTIFICATION_FLAGS_QUERY_KEY,
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async (): Promise<NotificationFlags> => {
      const { data, error } = await client.rpc("get_notification_flags");
      if (error) throw toAppError(error);

      // RPC returns jsonb (a JSON object). Merge over defaults so missing
      // keys fail-open as true (matches the edge function's fail-open).
      // Filter to known keys so a fork that adds a flag in SQL before
      // updating the TS types cannot leak unexpected shapes into cache.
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
