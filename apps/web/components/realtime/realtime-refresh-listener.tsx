"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@repo/db";
import type { AuthChangeEvent } from "@supabase/supabase-js";

interface RealtimeRefreshListenerProps {
  channel: string;
  event: string;
  debounceMs?: number;
}

export function RealtimeRefreshListener({
  channel,
  event,
  debounceMs = 1000,
}: RealtimeRefreshListenerProps) {
  const router = useRouter();
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  useEffect(() => {
    const supabase = createClient();

    // WHY: the broadcast fires before the server action clears the cache, so an immediate refresh reloads stale data.
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        routerRef.current.refresh();
      }, debounceMs);
    };

    const subscribe = () =>
      supabase
        .channel(channel, { config: { private: true } })
        .on("broadcast", { event }, scheduleRefresh)
        .subscribe();

    let activeChannel: ReturnType<typeof supabase.channel> | null = subscribe();

    const {
      data: { subscription: authSubscription },
    } = supabase.auth.onAuthStateChange((authEvent: AuthChangeEvent) => {
      if (authEvent === "TOKEN_REFRESHED" || authEvent === "SIGNED_IN") {
        if (activeChannel) supabase.removeChannel(activeChannel);
        activeChannel = subscribe();
      } else if (authEvent === "SIGNED_OUT") {
        if (activeChannel) supabase.removeChannel(activeChannel);
        activeChannel = null;
      }
    });

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      authSubscription.unsubscribe();
      if (activeChannel) supabase.removeChannel(activeChannel);
    };
  }, [channel, event, debounceMs]);

  return null;
}
