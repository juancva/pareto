"use client";

import { openCookiePreferences } from "@/lib/consent";

export function CookiePreferencesButton({ className }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={openCookiePreferences}>
      Cookie preferences
    </button>
  );
}
