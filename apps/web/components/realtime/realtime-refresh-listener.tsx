"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { subscribeToPageTopic } from "@repo/hooks";

interface RealtimeRefreshListenerProps {
  channel: "app-settings-updates" | "legal-pages-updates";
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
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        routerRef.current.refresh();
      }, debounceMs);
    };

    const unsubscribe = subscribeToPageTopic({ channel, event, onChange: scheduleRefresh });

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      unsubscribe();
    };
  }, [channel, event, debounceMs]);

  return null;
}
