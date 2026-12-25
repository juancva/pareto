"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { subscribeToBroadcast, type BroadcastChannel } from "@repo/hooks";

interface RealtimeRefreshListenerProps {
  channel: BroadcastChannel;
  event: string;
  debounceMs?: number;
  alsoOnConnect?: boolean;
}

export function RealtimeRefreshListener({
  channel,
  event,
  debounceMs = 1000,
  alsoOnConnect,
}: RealtimeRefreshListenerProps) {
  const router = useRouter();
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        routerRef.current.refresh();
      }, debounceMs);
    };

    const unsubscribe = subscribeToBroadcast({
      channel,
      event,
      onChange: scheduleRefresh,
      alsoOnConnect,
    });

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      unsubscribe();
    };
  }, [channel, event, debounceMs, alsoOnConnect]);

  return null;
}
