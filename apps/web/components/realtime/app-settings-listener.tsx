"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@pareto/db";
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

  useEffect(() => {
    const supabase = createClient();

    const subscribe = () =>
      supabase
        .channel("app-settings-updates", { config: { private: true } })
        .on("broadcast", { event: "settings_changed" }, () => {
          router.refresh();
        })
        .subscribe();

    let activeChannel: ReturnType<typeof supabase.channel> | null = subscribe();

    const {
      data: { subscription: authSubscription },
    } = supabase.auth.onAuthStateChange((authEvent: AuthChangeEvent) => {
      if (authEvent === "TOKEN_REFRESHED") {
        if (activeChannel) supabase.removeChannel(activeChannel);
        activeChannel = subscribe();
      } else if (authEvent === "SIGNED_OUT") {
        if (activeChannel) supabase.removeChannel(activeChannel);
        activeChannel = null;
      }
    });

    return () => {
      authSubscription.unsubscribe();
      if (activeChannel) supabase.removeChannel(activeChannel);
    };
  }, [router]);

  return null;
}
