"use client";

import { useEffect, useRef } from "react";
import { useIsMutating } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { profileKeys, useProfile } from "@repo/hooks";
import type { ThemePreference } from "@repo/types/auth";

export function ThemeSync() {
  const { setTheme } = useTheme();
  const saved = useProfile().data?.themePreference;
  const isSavingAChoice = useIsMutating({ mutationKey: profileKeys.change("theme") }) > 0;
  const seen = useRef<ThemePreference>(undefined);

  useEffect(() => {
    if (!saved || saved === seen.current) return;
    seen.current = saved;
    if (!isSavingAChoice) setTheme(saved);
  }, [saved, isSavingAChoice, setTheme]);

  return null;
}
