"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  getConsentStatus,
  setConsentStatus,
  subscribeToConsentChanges,
  CONSENT_GRANTED_EVENT,
} from "@/lib/consent";

/** Fixed bottom banner for GDPR/CCPA cookie consent. */
export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Sync with external system (localStorage) — same pattern as theme-switcher
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (getConsentStatus() === null) setVisible(true);

    // Sync banner with cross-tab consent changes
    return subscribeToConsentChanges((status) => {
      if (status !== null) setVisible(false);
      else setVisible(true); // Re-show if consent cleared (e.g., localStorage.clear())
    });
  }, []);

  if (!visible) return null;

  function accept() {
    const saved = setConsentStatus("granted");
    if (!saved) return; // Keep banner visible if localStorage write failed
    window.dispatchEvent(new Event(CONSENT_GRANTED_EVENT));
    setVisible(false);
  }

  function decline() {
    const saved = setConsentStatus("denied");
    if (!saved) return; // Keep banner visible if localStorage write failed
    setVisible(false);
  }

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 p-4"
    >
      <Card className="border-border bg-card pointer-events-auto mx-auto max-w-lg py-0 shadow-lg">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-card-foreground text-sm">
            We use cookies for analytics to improve your experience.{" "}
            <Link
              href="/legal/privacy"
              className="text-primary hover:text-primary/80 underline underline-offset-4"
            >
              Privacy policy
            </Link>
          </p>
          <div className="flex shrink-0 justify-end gap-2">
            <Button variant="outline" size="sm" onClick={decline}>
              Decline
            </Button>
            <Button size="sm" onClick={accept}>
              Accept
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
