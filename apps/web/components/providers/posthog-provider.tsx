"use client";

import posthog from "posthog-js";
import { PostHogProvider as PHProvider } from "@posthog/react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getEnvironment, isObservabilityEnabled } from "@/lib/observability/environment";
import { readPostHogConfig } from "@/lib/observability/posthog-config";
import { PRIVATE_CAPTURE_OPTIONS } from "@/lib/observability/scrub-event";
import { getConsentStatus, subscribeToConsentChanges, CONSENT_GRANTED_EVENT } from "@/lib/consent";

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  const [initialized, setInitialized] = useState(false);
  const initedRef = useRef(false);
  const addressHoldsOneTimeCode = usePathname() === "/confirm";

  useEffect(() => {
    if (addressHoldsOneTimeCode) return;

    function initPostHog() {
      if (initedRef.current) return;
      const config = readPostHogConfig();
      if (!config || !isObservabilityEnabled()) return;
      if (getConsentStatus() !== "granted") return;

      posthog.init(config.key, {
        api_host: config.host,
        defaults: "2026-01-30",
        ...PRIVATE_CAPTURE_OPTIONS,
      });
      posthog.register({ environment: getEnvironment() });
      initedRef.current = true;
      setInitialized(true);
    }

    initPostHog();
    window.addEventListener(CONSENT_GRANTED_EVENT, initPostHog);

    const unsubscribe = subscribeToConsentChanges((status) => {
      if (status === "granted" && !initedRef.current) {
        if (posthog.__loaded) {
          posthog.opt_in_capturing();
          posthog.register({ environment: getEnvironment() });
          initedRef.current = true;
          setInitialized(true);
        } else {
          initPostHog();
        }
      } else if (status !== "granted" && initedRef.current) {
        posthog.reset();
        posthog.opt_out_capturing();
        initedRef.current = false;
        setInitialized(false);
      }
    });

    return () => {
      window.removeEventListener(CONSENT_GRANTED_EVENT, initPostHog);
      unsubscribe();
    };
  }, [addressHoldsOneTimeCode]);

  if (!initialized) return <>{children}</>;

  return <PHProvider client={posthog}>{children}</PHProvider>;
}
