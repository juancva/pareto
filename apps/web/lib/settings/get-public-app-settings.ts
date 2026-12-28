import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createAnonServerClient } from "@/lib/supabase/anon";
import { AUTH_MAGIC_LINK_KEY, parseBooleanSetting } from "@/lib/settings/flags";
import { logError } from "@/lib/logging";
import { AppError, toAppError } from "@repo/db/errors";
import { readForServerPage } from "@repo/hooks";
import type { Database } from "@repo/types";
import { toPublicIdOutput, type PublicIdOutput } from "@repo/utils";

export const PUBLIC_APP_SETTINGS_TAG = "public-app-settings";

export type PublicAppSetting =
  Database["public"]["Functions"]["get_public_app_settings"]["Returns"][number];

export interface PublicAppSettings {
  appName: string;
  supportEmail: string;
  magicLinkEnabled: boolean;
  publicIdOutput: PublicIdOutput;
  raw: PublicAppSetting[];
}

const FALLBACK_SUPPORT_EMAIL = "support@example.test";
export const FALLBACK_APP_NAME = "Pareto";

const SECONDS_BETWEEN_FAILED_READS = 10;

let lastFailure: { error: AppError; retryAt: number } | null = null;

const fetchPublicAppSettings = unstable_cache(
  async (): Promise<PublicAppSetting[]> => {
    if (lastFailure && Date.now() < lastFailure.retryAt) throw lastFailure.error;
    const { data, error } = await readForServerPage(
      createAnonServerClient(),
      "get_public_app_settings",
    );

    if (error) {
      const failure = toAppError(error);
      lastFailure = {
        error: failure,
        retryAt: Date.now() + SECONDS_BETWEEN_FAILED_READS * 1000,
      };
      await logError("settings.get_public_app_settings", error.message, {
        code: error.code,
      });
      throw failure;
    }

    return data ?? [];
  },
  ["public-app-settings"],
  { tags: [PUBLIC_APP_SETTINGS_TAG], revalidate: 300 },
);

const limitStaticPageToSeconds = unstable_cache(
  async () => true,
  ["public-app-settings-unavailable"],
  { revalidate: SECONDS_BETWEEN_FAILED_READS },
);

async function renderDefaultsUntilTheNextRead(failure: unknown): Promise<PublicAppSetting[]> {
  if (!(failure instanceof AppError)) throw failure;
  await limitStaticPageToSeconds();
  return [];
}

function textSetting(settings: PublicAppSetting[], key: string): string | undefined {
  const value = settings.find((setting) => setting.key === key)?.value;
  return typeof value === "string" ? value : undefined;
}

export const getPublicAppSettings = cache(async (): Promise<PublicAppSettings> => {
  const raw = await fetchPublicAppSettings().catch(renderDefaultsUntilTheNextRead);
  const appName = textSetting(raw, "app_name") ?? FALLBACK_APP_NAME;
  const supportEmail = textSetting(raw, "support_email") ?? FALLBACK_SUPPORT_EMAIL;
  const magicLinkEnabled = parseBooleanSetting(
    raw.find((s) => s.key === AUTH_MAGIC_LINK_KEY)?.value,
  );

  const publicIdOutput = toPublicIdOutput(raw.find((s) => s.key === "public_id_output")?.value);

  return { appName, supportEmail, magicLinkEnabled, publicIdOutput, raw };
});
