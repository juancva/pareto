"use client";

import { useEffect } from "react";
import { createClient } from "@repo/db";
import { succeed } from "@repo/db/call-function";
import { toAppError } from "@repo/db/errors";
import { reportHiddenFailure } from "@/lib/errors/report-failure";

const INTERVAL_MS = 60_000;

export function ActivityHeartbeat() {
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    function ping() {
      if (document.visibilityState !== "visible") return;
      void succeed(supabase.rpc("touch_user_activity")).catch((error: unknown) => {
        const failure = toAppError(error);
        if (cancelled || failure.code === "rate_limited") return;
        reportHiddenFailure("activity-heartbeat", failure);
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
