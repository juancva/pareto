"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { useProfile } from "@repo/hooks";

export function ThemeSync() {
  const { setTheme } = useTheme();
  const { data: profile } = useProfile();
  const synced = useRef(false);

  useEffect(() => {
    if (synced.current) return;
    if (!profile?.themePreference) return;
    setTheme(profile.themePreference);
    synced.current = true;
  }, [profile?.themePreference, setTheme]);

  return null;
}
