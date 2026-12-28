"use client";

import { loadConsentedPostHog, revokePostHog } from "@/lib/observability";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { subscribeToConsentChanges } from "@/lib/consent";

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  const addressHoldsOneTimeCode = usePathname() === "/confirm";

  useEffect(() => {
    const controller = new AbortController();

    function start() {
      if (!addressHoldsOneTimeCode) void loadConsentedPostHog(controller.signal);
    }

    start();
    const unsubscribe = subscribeToConsentChanges((status) => {
      if (status === "granted") start();
      else revokePostHog();
    });

    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [addressHoldsOneTimeCode]);

  return children;
}
