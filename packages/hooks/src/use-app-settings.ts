"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { appSettingsKeys } from "./query-keys/app-settings";
import { useRealtimeChannel } from "./use-realtime-channel";
import { appSettingsQueryOptions } from "./queries/app-settings";

export function useAppSettings() {
  useRealtimeChannel({
    channel: "app-settings-updates",
    event: "settings_changed",
    invalidateKey: appSettingsKeys.all,
  });

  return useQuery(appSettingsQueryOptions(createClient()));
}
