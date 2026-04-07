"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { appSettingsKeys } from "@/lib/query-keys/app-settings";

/**
 * Subscribes to Realtime broadcast on app_settings changes and invalidates
 * the React Query cache. Side-effect only (returns void).
 */
function useRealtimeAppSettings(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel("app-settings-updates")
      .on("broadcast", { event: "settings_changed" }, () => {
        queryClient.invalidateQueries({ queryKey: appSettingsKeys.all });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);
}

export { useRealtimeAppSettings };
