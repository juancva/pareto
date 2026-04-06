import "server-only";

import { unstable_cache } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import type { Database } from "@/types/database.types";

export const PUBLIC_APP_SETTINGS_TAG = "public-app-settings";

export interface PublicAppSetting {
  key: string;
  value: Database["public"]["Tables"]["app_settings"]["Row"]["value"];
  description: string | null;
}

export interface PublicAppSettings {
  supportEmail: string;
  raw: PublicAppSetting[];
}

const FALLBACK_SUPPORT_EMAIL = "support@example.com";

const fetchPublicAppSettings = unstable_cache(
  async (): Promise<PublicAppSetting[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_public_app_settings");

    if (error) {
      await logError("settings.get_public_app_settings", error.message, {
        code: error.code,
      });
      return [];
    }

    return (data ?? []) as PublicAppSetting[];
  },
  ["public-app-settings"],
  { tags: [PUBLIC_APP_SETTINGS_TAG], revalidate: 300 },
);

/**
 * Returns public app settings (anon-safe), cached server-side.
 * Cache invalidates via `revalidateTag(PUBLIC_APP_SETTINGS_TAG)` after admin updates.
 */
export async function getPublicAppSettings(): Promise<PublicAppSettings> {
  const raw = await fetchPublicAppSettings();
  const supportEmail =
    (raw.find((s) => s.key === "support_email")?.value as string | undefined) ??
    FALLBACK_SUPPORT_EMAIL;

  return { supportEmail, raw };
}
