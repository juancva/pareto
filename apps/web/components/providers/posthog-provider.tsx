"use client";

import { loadConsentedPostHog } from "@/lib/observability";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { getEnvironment } from "@/lib/observability/environment";
import { readPostHogConfig } from "@/lib/observability/posthog-config";
import { PRIVATE_CAPTURE_OPTIONS } from "@/lib/observability/scrub-event";
import { subscribeToConsentChanges, CONSENT_GRANTED_EVENT } from "@/lib/consent";

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  const client = useRef<Awaited<ReturnType<typeof loadConsentedPostHog>>>(null);
  const addressHoldsOneTimeCode = usePathname() === "/confirm";

  useEffect(() => {
    let disposed = false;

    async function start() {
      const config = readPostHogConfig();
      if (!config || addressHoldsOneTimeCode || client.current) return;
      const posthog = await loadConsentedPostHog();
      if (!posthog || disposed || client.current) return;
      if (posthog.__loaded) {
        posthog.opt_in_capturing();
      } else {
        posthog.init(config.key, {
          api_host: config.host,
          defaults: "2026-01-30",
          ...PRIVATE_CAPTURE_OPTIONS,
        });
      }
      posthog.register({ environment: getEnvironment() });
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
      disposed = true;
      window.removeEventListener(CONSENT_GRANTED_EVENT, start);
      unsubscribe();
    };
  }, [addressHoldsOneTimeCode]);

  return children;
}
