"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@repo/db";
import type { AuthChangeEvent } from "@supabase/supabase-js";

interface RealtimeRefreshListenerProps {
  /** Realtime topic to join, e.g. "app-settings-updates". */
  channel: string;
  /** Broadcast event name to listen for, e.g. "settings_changed". */
  event: string;
  /** Deferred-refresh window; see the race comment below before lowering it. */
  debounceMs?: number;
}

/**
 * Live Refresh primitive (Mechanism B): subscribes once (per browser tab) to a
 * Realtime broadcast channel and calls `router.refresh()` (debounced) whenever
 * the event fires.
 *
 * Why: RSC-pure surfaces (server fetches wrapped in `unstable_cache` +
 * `revalidateTag`: app settings in sidebar/navbar/footer/<title>, legal pages)
 * only re-execute on full navigation. Other tabs would never see a change
 * without a hard reload. This listener triggers a server refresh so every
 * server-rendered consumer of the channel's entity picks up the new value live.
 *
 * Use ONLY for RSC-pure/anon surfaces. Client components reading mutable data
 * use the canonical entity hook instead (Live Query, Mechanism A); never both
 * mechanisms for the same UI. Standard: `supabase/realtime-by-default`.
 *
 * Mount once per channel in the closest layout that covers the consumers
 * (root layout for app-settings, legal layout for legal pages). Renders nothing.
 */
export function RealtimeRefreshListener({
  channel,
  event,
  debounceMs = 1000,
}: RealtimeRefreshListenerProps) {
  const router = useRouter();
  // Keep router in a ref so the subscribe effect can run exactly once for the
  // lifetime of the tab. `useRouter()` returns a stable identity in App Router
  // production, but Fast Refresh and some test harnesses can swap it; relying
  // on it as a dep causes channel teardown/rebuild on every render.
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  useEffect(() => {
    const supabase = createClient();

    // The broadcast fires from a DB trigger at UPDATE commit, BEFORE the
    // server action reaches its revalidateTag() call. An immediate refresh
    // can win that race and re-serve the stale unstable_cache entry (verified
    // live 2026-06-09: the /login magic-link flag kept rendering the old
    // value until the NEXT broadcast). Deferring + debouncing the refresh
    // lets revalidateTag land first; 1s of extra latency is invisible for a
    // cross-session settings ping.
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
        // Rebuild on token refresh AND on initial session restore so that
        // private=true broadcasts inherit the freshly-restored JWT instead of
        // an anonymous one captured at mount.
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
