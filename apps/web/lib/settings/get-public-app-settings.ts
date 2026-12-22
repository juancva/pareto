import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createAnonServerClient } from "@/lib/supabase/anon";
import { AUTH_MAGIC_LINK_KEY, parseBooleanSetting } from "@/lib/settings/flags";
import { logError } from "@/lib/logging";
import type { Database } from "@repo/types";

export const PUBLIC_APP_SETTINGS_TAG = "public-app-settings";

export type PublicAppSetting =
  Database["public"]["Functions"]["get_public_app_settings"]["Returns"][number];

export interface PublicAppSettings {
  appName: string;
  supportEmail: string;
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

export const getPublicAppSettings = cache(async (): Promise<PublicAppSettings> => {
  const raw = await fetchPublicAppSettings();
  const appName =
    (raw.find((s) => s.key === "app_name")?.value as string | undefined) ?? FALLBACK_APP_NAME;
  const supportEmail =
    (raw.find((s) => s.key === "support_email")?.value as string | undefined) ??
    FALLBACK_SUPPORT_EMAIL;
  const magicLinkEnabled = parseBooleanSetting(
    raw.find((s) => s.key === AUTH_MAGIC_LINK_KEY)?.value,
  );

  return { appName, supportEmail, magicLinkEnabled, raw };
});
