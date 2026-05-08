"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@pareto/db";
import { toAppError } from "@pareto/db/errors";
import { useRealtimeChannel, CACHE_TIERS } from "@pareto/hooks";
import { reportError } from "@/lib/observability";
import { updateNotificationFlagAction } from "@/lib/actions/notification-flags";
import type { NotificationFlagKey } from "@/lib/notifications/flag-keys";

/**
 * NotificationFlags
 *
 * Mirrors the seeded keys in the migration. Forks adding a new flag must:
 *   1. Seed the row in app_settings (migration)
 *   2. Add the key to update_notification_flag() whitelist (migration)
 *   3. Add the key to NOTIFICATION_FLAG_KEYS in lib/actions/notification-flags.ts
 *   4. Add a property here
 *   5. Add the toggle to the Notifications tab UI
 *   6. Map the corresponding email template in supabase/functions/send-email/index.ts
 *      (TEMPLATE_FLAG_MAP)
 */
export interface NotificationFlags {
  email_welcome_enabled: boolean;
  email_security_alert_enabled: boolean;
}

const DEFAULT_FLAGS: NotificationFlags = {
  email_welcome_enabled: true,
  email_security_alert_enabled: true,
};

/** TanStack Query key. Re-uses the app-settings root so any cross-cutting
 *  invalidation (settings_changed broadcast) catches both queries. */
const NOTIFICATION_FLAGS_KEY = ["app-settings", "notification-flags"] as const;

/**
 * Reads admin notification flags + subscribes to the existing
 * `app-settings-updates` broadcast channel so a second admin session sees
 * toggles flip without a manual refresh.
 *
 * Used only by the admin Notifications tab. The send-email edge function
 * reads flags directly via the service-role-only get_notification_flag RPC.
 */
export function useNotificationFlags() {
  useRealtimeChannel({
    channel: "app-settings-updates",
    event: "settings_changed",
    invalidateKey: NOTIFICATION_FLAGS_KEY,
  });

  return useQuery({
    queryKey: NOTIFICATION_FLAGS_KEY,
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async (): Promise<NotificationFlags> => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_notification_flags");
      if (error) throw toAppError(error);

      // RPC returns jsonb (a JSON object). Merge over defaults so missing
      // keys fail-open as true (matches the edge function's fail-open).
      const flags = (data ?? {}) as Partial<NotificationFlags>;
      return { ...DEFAULT_FLAGS, ...flags };
    },
  });
}

interface ToggleArgs {
  key: NotificationFlagKey;
  value: boolean;
}

/**
 * Mutation: toggle a notification flag with optimistic UI.
 *
 * On error, rolls back the optimistic update and surfaces the error message
 * so the caller can show a toast. Realtime broadcast confirms the change in
 * other admin sessions.
 */
export function useToggleNotificationFlag() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ key, value }: ToggleArgs) => {
      const result = await updateNotificationFlagAction({ key, value });
      if (result.error) throw new Error(result.error.message);
      return result;
    },
    onMutate: async ({ key, value }) => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATION_FLAGS_KEY });
      const previous = queryClient.getQueryData<NotificationFlags>(NOTIFICATION_FLAGS_KEY);
      queryClient.setQueryData<NotificationFlags>(NOTIFICATION_FLAGS_KEY, (current) => ({
        ...(current ?? DEFAULT_FLAGS),
        [key]: value,
      }));
      return { previous };
    },
    onError: (err, _args, ctx) => {
      // A concurrent Realtime update could have arrived between onMutate and
      // here; the rollback may briefly overwrite a fresh value. onSettled's
      // invalidate refetches and converges within one tick, so the flicker is
      // bounded. Don't remove onSettled.
      if (ctx?.previous) {
        queryClient.setQueryData(NOTIFICATION_FLAGS_KEY, ctx.previous);
      }
      reportError(err);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: NOTIFICATION_FLAGS_KEY });
    },
  });
}
