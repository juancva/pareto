"use client";

import { useEffect } from "react";
import { createClient } from "@pareto/db";
import { reportError } from "@/lib/observability";

/**
 * Pings touch_user_activity() every 60 seconds while the tab is visible.
 * Complements the proxy.ts middleware ping to capture presence the middleware
 * misses (React Query refetches, modal usage, page dwell).
 *
 * Full design + tuning parameters: docs/features/admin/user-activity-tracking.md
 */
const INTERVAL_MS = 60_000;

export function ActivityHeartbeat() {
  useEffect(() => {
    // Client is created per mount, not at module level: @pareto/db
    // createClient() is not a singleton and would throw during SSR module
    // evaluation. (app)/layout mounts once per session, so the cost is
    // negligible. If this component is ever moved to a subtree that
    // re-mounts on route change, revisit.
    const supabase = createClient();
    let cancelled = false;

    function ping() {
      if (document.visibilityState !== "visible") return;
      // entity-hook-ssot: bypass — fire-and-forget heartbeat, produces no UI state, no hook needed — authorized by juancva on 2026-05-13
      void supabase.rpc("touch_user_activity").then((result) => {
        // Guard prevents a late-resolving promise from logging after the
        // component has already unmounted (orphaned closure in dev Strict
        // Mode double-mount and on fast route changes).
        if (cancelled) return;
        if (result.error) {
          // Route through structured logging instead of console.warn so a
          // regression is detectable in production. User-facing silence
          // is preserved (no throw, no toast).
          reportError(result.error, {
            source: "activity-heartbeat",
            code: (result.error as { code?: string }).code ?? null,
          });
        }
      });
    }

    ping();
    const id = setInterval(ping, INTERVAL_MS);

    function onVisibilityChange() {
      if (document.visibilityState === "visible") ping();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return null;
}
