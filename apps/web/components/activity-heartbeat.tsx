"use client";

import { useEffect } from "react";
import { createClient } from "@repo/db";
import { reportHiddenFailure } from "@/lib/errors/report-failure";

const INTERVAL_MS = 60_000;

export function ActivityHeartbeat() {
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    function ping() {
      if (document.visibilityState !== "visible") return;
      void supabase.rpc("touch_user_activity").then((result) => {
        if (result.error && !cancelled) reportHiddenFailure("activity-heartbeat", result.error);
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
