"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { useRealtimeChannel } from "./use-realtime-channel";
import {
  notificationFlagsQueryOptions,
  NOTIFICATION_FLAGS_QUERY_KEY,
} from "./queries/notification-flags";

export function useNotificationFlags() {
  useRealtimeChannel({
    channel: "app-settings-updates",
    event: "settings_changed",
    invalidateKey: NOTIFICATION_FLAGS_QUERY_KEY,
  });

  return useQuery(notificationFlagsQueryOptions(createClient()));
}
