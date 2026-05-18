"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@pareto/db";
import { toAppError } from "@pareto/db/errors";
import type { Database } from "@pareto/types";

import { appSettingsKeys } from "./query-keys/app-settings";
import { CACHE_TIERS } from "./query-config";
import { useRealtimeChannel } from "./use-realtime-channel";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** Narrow type matching actual RPC return (audit fields excluded). */
export interface AppSetting {
  key: string;
  value: Database["public"]["Tables"]["app_settings"]["Row"]["value"];
  description: string | null;
}

/* ------------------------------------------------------------------ */
/*  Hooks                                                              */
/* ------------------------------------------------------------------ */

/** Fetches all app settings (admin-only). Includes a Realtime subscription
 *  that invalidates on settings_changed events. */
export function useAppSettings() {
  useRealtimeChannel({
    channel: "app-settings-updates",
    event: "settings_changed",
    invalidateKey: appSettingsKeys.all,
  });

  return useQuery({
    queryKey: appSettingsKeys.all,
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_app_settings");
      if (error) throw toAppError(error);
      return (data ?? []) as AppSetting[];
    },
    meta: { errorHandler: (err: unknown) => console.error("[pareto/hooks] query error", err) },
  });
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
  return useQuery({
    queryKey: appSettingsKeys.public,
    staleTime: CACHE_TIERS.STABLE,
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_public_app_settings");
      if (error) throw toAppError(error);
      return (data ?? []) as AppSetting[];
    },
    meta: { errorHandler: (err: unknown) => console.error("[pareto/hooks] query error", err) },
  });
}
