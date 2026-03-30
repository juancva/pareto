"use client";

import posthog from "posthog-js";
import { PostHogProvider as PHProvider } from "@posthog/react";
import { useEffect, useRef, useState } from "react";
import { getEnvironment, isObservabilityEnabled } from "@/lib/observability/environment";
import { getConsentStatus, CONSENT_GRANTED_EVENT } from "@/lib/consent";

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  const [initialized, setInitialized] = useState(false);
  const initedRef = useRef(false);

  useEffect(() => {
    function initPostHog() {
      if (initedRef.current) return;
      const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
      if (!key || !isObservabilityEnabled()) return;
      if (getConsentStatus() !== "granted") return;

      posthog.init(key, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
        defaults: "2026-01-30",
      });
      posthog.register({ environment: getEnvironment() });
      initedRef.current = true;
      setInitialized(true);
    }

    initPostHog();
    window.addEventListener(CONSENT_GRANTED_EVENT, initPostHog);
    return () => window.removeEventListener(CONSENT_GRANTED_EVENT, initPostHog);
  }, []);

  if (!initialized) return <>{children}</>;

  return <PHProvider client={posthog}>{children}</PHProvider>;
}
