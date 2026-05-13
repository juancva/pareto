"use client";

import { useEffect } from "react";
import { createClient } from "@pareto/db";

/**
 * Pings touch_user_activity() every 60 seconds while the tab is visible.
 * Complements the proxy.ts middleware ping (which only fires on Next.js
 * navigations) to also capture React Query interactions, mutations, modal
 * usage, and any presence that does not cross the middleware boundary.
 *
 * The RPC self-throttles in SQL (UPDATE only if last_active_at older than
 * 1 minute), so calling every 60s is cheap and idempotent.
 *
 * Skips work when document.visibilityState !== "visible" so background tabs
 * do not inflate activity counts.
 */
const INTERVAL_MS = 60_000;

export function ActivityHeartbeat() {
  useEffect(() => {
    const supabase = createClient();

    function ping() {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      void supabase.rpc("touch_user_activity").then((result) => {
        if (result.error) {
          console.warn("[activity-heartbeat] ping failed", result.error.message);
        }
      });
    }

    ping();
    const id = window.setInterval(ping, INTERVAL_MS);

    function onVisibilityChange() {
      if (document.visibilityState === "visible") {
        ping();
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return null;
}
