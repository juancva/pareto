"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@repo/db";
import type { AuthChangeEvent } from "@supabase/supabase-js";

/**
 * Subscribes once (per browser tab) to the `app-settings-updates` Realtime
 * channel and calls `router.refresh()` whenever the broadcast event fires.
 *
 * Why: `getPublicAppSettings()` is a server fetch wrapped in `unstable_cache`
 * with `revalidateTag`. The mutation invalidates the tag, but already-rendered
 * server layouts (sidebar, marketing navbar/footer, legal navbar/footer, root
 * <title>) will only re-execute on full navigation. Other tabs would never
 * see the change without a hard reload. This listener triggers a server
 * refresh so every server-rendered consumer picks up the new value live.
 *
 * Mounted once in the root layout. Renders nothing.
 */
export function AppSettingsRealtimeListener() {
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
      }, 1000);
    };

    const subscribe = () =>
      supabase
        .channel("app-settings-updates", { config: { private: true } })
        .on("broadcast", { event: "settings_changed" }, scheduleRefresh)
        .subscribe();

    let activeChannel: ReturnType<typeof supabase.channel> | null = subscribe();

    const {
      data: { subscription: authSubscription },
    } = supabase.auth.onAuthStateChange((authEvent: AuthChangeEvent) => {
      if (authEvent === "TOKEN_REFRESHED" || authEvent === "SIGNED_IN") {
        // Rebuild on token refresh AND on initial session restore so that
        // private=true broadcasts (when a fork enables them) inherit the
        // freshly-restored JWT instead of an anonymous one captured at mount.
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
  }, []);

  return null;
}
