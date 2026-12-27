"use client";

import { loadConsentedPostHog } from "@/lib/observability";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { getEnvironment } from "@/lib/observability/environment";
import { subscribeToConsentChanges, CONSENT_GRANTED_EVENT } from "@/lib/consent";

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  const client = useRef<Awaited<ReturnType<typeof loadConsentedPostHog>> | undefined>(undefined);
  const addressHoldsOneTimeCode = usePathname() === "/confirm";

  useEffect(() => {
    const controller = new AbortController();

    async function start() {
      if (addressHoldsOneTimeCode || client.current) return;
      const posthog = await loadConsentedPostHog(controller.signal);
      if (!posthog || controller.signal.aborted || client.current) return;
      if (client.current === null) {
        posthog.opt_in_capturing();
        posthog.register({ environment: getEnvironment() });
      }
      client.current = posthog;
    }

    void start();
    window.addEventListener(CONSENT_GRANTED_EVENT, start);
    const unsubscribe = subscribeToConsentChanges((status) => {
      if (status === "granted") {
        void start();
      } else if (client.current) {
        client.current.reset();
        client.current.opt_out_capturing();
        client.current = null;
      }
    });

    return () => {
      controller.abort();
      window.removeEventListener(CONSENT_GRANTED_EVENT, start);
      unsubscribe();
    };
  }, [addressHoldsOneTimeCode]);

  return children;
}
