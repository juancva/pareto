"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { useProfile } from "@pareto/hooks";

/**
 * Bridges the server-of-record theme preference (profiles.theme_preference)
 * into next-themes once per mount. Mounted under (app) so it only runs for
 * authenticated users; anon users keep next-themes default + localStorage.
 *
 * Why useRef gate: we sync ONCE per mount. After that, in-session theme
 * changes flow ONE WAY (this device -> DB). Cross-device live sync is
 * intentionally disabled to avoid surprise theme flips while the user is
 * actively interacting on another device. Next mount or full reload picks
 * up the latest server value.
 */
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
