"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@blueprint/db";
import { adminKeys } from "@blueprint/hooks";

/**
 * Subscribes to Realtime broadcast on admin-relevant profile changes
 * (role, activation status) and invalidates the admin users cache.
 * Side-effect only (returns void).
 *
 * TOKEN_REFRESHED handling: supabase-js does not auto-rejoin broadcast channels
 * after a token refresh. We listen for the event and re-subscribe manually.
 * Per auth-listener-sync-only standard, the listener is synchronous: no
 * await inside the callback.
 *
 * TODO(phase-3): consolidate this into useRealtimeChannel
 */
function useRealtimeAdminUsers(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const supabase = createClient();

    const subscribe = () =>
      supabase
        .channel("admin-users-updates")
        .on("broadcast", { event: "user_updated" }, () => {
          queryClient.invalidateQueries({ queryKey: adminKeys.users() });
        })
        .subscribe();

    let channel = subscribe();

    // Re-subscribe after token refresh: broadcast channels do not auto-rejoin.
    // The listener MUST stay synchronous (auth-listener-sync-only standard).
    const {
      data: { subscription: authSubscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "TOKEN_REFRESHED") {
        supabase.removeChannel(channel);
        channel = subscribe();
      }
    });

    return () => {
      authSubscription.unsubscribe();
      supabase.removeChannel(channel);
    };
  }, [queryClient]);
}

export { useRealtimeAdminUsers };
