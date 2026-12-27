"use client";

import { loadConsentedPostHog, revokePostHog } from "@/lib/observability";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { subscribeToConsentChanges, CONSENT_GRANTED_EVENT } from "@/lib/consent";

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  const addressHoldsOneTimeCode = usePathname() === "/confirm";

  useEffect(() => {
    const controller = new AbortController();

    function start() {
      if (!addressHoldsOneTimeCode) void loadConsentedPostHog(controller.signal);
    }

    start();
    window.addEventListener(CONSENT_GRANTED_EVENT, start);
    const unsubscribe = subscribeToConsentChanges((status) => {
      if (status === "granted") start();
      else revokePostHog();
    });

    return () => {
      controller.abort();
      window.removeEventListener(CONSENT_GRANTED_EVENT, start);
      unsubscribe();
    };
  }, [addressHoldsOneTimeCode]);

  return children;
}
