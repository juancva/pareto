"use client";

import { openCookiePreferences } from "@/lib/consent";
import { readPostHogConfig } from "@/lib/observability/posthog-config";

export function CookiePreferencesButton({ className }: { className?: string }) {
  if (!readPostHogConfig()) return null;

  return (
    <button type="button" className={className} onClick={openCookiePreferences}>
      Cookie preferences
    </button>
  );
}
