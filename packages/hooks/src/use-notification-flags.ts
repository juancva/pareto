"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@pareto/db";

import { useRealtimeChannel } from "./use-realtime-channel";
import {
  notificationFlagsQueryOptions,
  NOTIFICATION_FLAGS_QUERY_KEY,
} from "./queries/notification-flags";

/**
 * Reads admin notification flags + subscribes to the existing
 * app-settings-updates broadcast channel so a second admin session sees
 * toggles flip without a manual refresh.
 *
 * Used only by the admin Notifications tab. The send-email edge function
 * reads flags directly via the service-role-only get_notification_flag RPC.
 */
export function useNotificationFlags() {
  useRealtimeChannel({
    channel: "app-settings-updates",
    event: "settings_changed",
    invalidateKey: NOTIFICATION_FLAGS_QUERY_KEY,
  });

  return useQuery(notificationFlagsQueryOptions(createClient()));
}
