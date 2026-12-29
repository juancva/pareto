"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  getConsentStatus,
  setConsentStatus,
  subscribeToConsentChanges,
  subscribeToPreferencesOpened,
} from "@/lib/consent";
import { keepFocusOnPress } from "@/lib/keep-focus-on-press";
import { LEGAL_PAGES, legalPath } from "@/lib/legal/legal-pages";
import { readPostHogConfig } from "@/lib/observability/posthog-config";

type OpenChoice = { openedFrom: HTMLElement | null };

const FIRST_VISIT: OpenChoice = { openedFrom: null };

function useConsentChoice() {
  const [choice, setChoice] = useState<OpenChoice | null>(null);
  const regionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- consent is only readable in the browser, after hydration
    if (getConsentStatus() === null) setChoice(FIRST_VISIT);

    const stopHearingChanges = subscribeToConsentChanges((status) =>
      setChoice(status === null ? FIRST_VISIT : null),
    );
    const stopHearingOpened = subscribeToPreferencesOpened(() => {
      const { activeElement } = document;
      setChoice({ openedFrom: activeElement instanceof HTMLElement ? activeElement : null });
    });
    return () => {
      stopHearingChanges();
      stopHearingOpened();
    };
  }, []);

  useEffect(() => {
    if (!choice?.openedFrom) return;
    const { openedFrom } = choice;
    regionRef.current?.focus();
    return () => openedFrom.focus();
  }, [choice]);

  return { isOpen: choice !== null, regionRef };
}

export function CookieConsentBanner() {
  const { isOpen, regionRef } = useConsentChoice();
  if (!isOpen || !readPostHogConfig()) return null;

  return (
    <div
      ref={regionRef}
      tabIndex={-1}
      role="region"
      aria-label="Cookie consent"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 p-4 outline-none"
    >
      <Card className="border-border bg-card pointer-events-auto mx-auto max-w-lg py-0 shadow-lg">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-card-foreground text-sm">
            We use cookies for analytics to improve your experience.{" "}
            <Link
              href={legalPath("privacy")}
              className="text-primary hover:text-primary/80 underline underline-offset-4"
            >
              {LEGAL_PAGES.privacy.title}
            </Link>
          </p>
          <div className="flex shrink-0 justify-end gap-2" onMouseDown={keepFocusOnPress}>
            <Button variant="outline" size="sm" onClick={() => setConsentStatus("denied")}>
              Decline
            </Button>
            <Button size="sm" onClick={() => setConsentStatus("granted")}>
              Accept
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
