"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@pareto/db";

import { appSettingsKeys } from "./query-keys/app-settings";
import { useRealtimeChannel } from "./use-realtime-channel";
import { appSettingsQueryOptions, publicAppSettingsQueryOptions } from "./queries/app-settings";

/** Fetches all app settings (admin-only). Includes a Realtime subscription
 *  that invalidates on settings_changed events. */
export function useAppSettings() {
  useRealtimeChannel({
    channel: "app-settings-updates",
    event: "settings_changed",
    invalidateKey: appSettingsKeys.all,
  });

  return useQuery(appSettingsQueryOptions(createClient()));
}

/**
 * Fetches public app settings. Available to all users including anonymous.
 *
 * realtime: skipped — consumed on public/unauthenticated routes where a
 * Realtime channel cannot be established without auth. STABLE cache tier
 * (5 min staleTime) keeps drift bounded. Authorized by polish-template
 * iter-6 Wave 3 on 2026-05-17.
 */
export function usePublicAppSettings() {
  return useQuery(publicAppSettingsQueryOptions(createClient()));
}
