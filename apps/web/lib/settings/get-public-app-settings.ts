import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createAnonServerClient } from "@/lib/supabase/anon";
import { logError } from "@/lib/logging";
import type { Database } from "@repo/types";

export const PUBLIC_APP_SETTINGS_TAG = "public-app-settings";

export type PublicAppSetting =
  Database["public"]["Functions"]["get_public_app_settings"]["Returns"][number];

export interface PublicAppSettings {
  appName: string;
  supportEmail: string;
  /** Whether the login page offers magic-link (passwordless) sign-in. */
  magicLinkEnabled: boolean;
  raw: PublicAppSetting[];
}

const FALLBACK_SUPPORT_EMAIL = "support@example.com";
const FALLBACK_APP_NAME = "Pareto";

const fetchPublicAppSettings = unstable_cache(
  async (): Promise<PublicAppSetting[]> => {
    const supabase = createAnonServerClient();
    const { data, error } = await supabase.rpc("get_public_app_settings");

    if (error) {
      await logError("settings.get_public_app_settings", error.message, {
        code: error.code,
      });
      return [];
    }

    return data ?? [];
  },
  ["public-app-settings"],
  { tags: [PUBLIC_APP_SETTINGS_TAG], revalidate: 300 },
);

/**
 * Returns public app settings (anon-safe), cached server-side.
 * Cache invalidates via `revalidateTag(PUBLIC_APP_SETTINGS_TAG)` after admin updates.
 *
 * S1-S17: React.cache() deduplicates calls within the same RSC request (e.g., login/page.tsx
 * and AuthSplitLayout both call this; without cache() the DB round-trip runs twice).
 * unstable_cache() handles cross-request caching (5-minute TTL).
 */
export const getPublicAppSettings = cache(async (): Promise<PublicAppSettings> => {
  const raw = await fetchPublicAppSettings();
  const appName =
    (raw.find((s) => s.key === "app_name")?.value as string | undefined) ?? FALLBACK_APP_NAME;
  const supportEmail =
    (raw.find((s) => s.key === "support_email")?.value as string | undefined) ??
    FALLBACK_SUPPORT_EMAIL;
  // Fail open: a missing or malformed row keeps magic link available (the
  // template default) instead of silently removing a sign-in method.
  const magicLinkValue = raw.find((s) => s.key === "auth_magic_link_enabled")?.value;
  const magicLinkEnabled = typeof magicLinkValue === "boolean" ? magicLinkValue : true;

  return { appName, supportEmail, magicLinkEnabled, raw };
});
