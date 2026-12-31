import "server-only";

import { cache } from "react";
import { createAnonServerClient } from "@/lib/supabase/anon";
import { AUTH_MAGIC_LINK_KEY, parseBooleanSetting } from "@/lib/settings/flags";
import { logError } from "@/lib/logging";
import { limitStaticPageTo, serverCache } from "@/lib/server-cache";
import { AppError, toAppError } from "@repo/db/errors";
import { readForServerPage } from "@repo/hooks/server-read";
import type { Database } from "@repo/types";

type PublicAppSetting =
  Database["public"]["Functions"]["get_public_app_settings"]["Returns"][number];

export interface PublicAppSettings {
  magicLinkEnabled: boolean;
}

const SECONDS_BETWEEN_FAILED_READS = 10;

let lastFailure: { error: AppError; retryAt: number } | null = null;

export const publicAppSettingsCache = serverCache(
  "public-app-settings",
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
);

async function renderDefaultsUntilTheNextRead(failure: unknown): Promise<PublicAppSetting[]> {
  if (!(failure instanceof AppError)) throw failure;
  await limitStaticPageTo(SECONDS_BETWEEN_FAILED_READS);
  return [];
}

export const getPublicAppSettings = cache(async (): Promise<PublicAppSettings> => {
  const settings = await publicAppSettingsCache.read().catch(renderDefaultsUntilTheNextRead);
  const magicLinkEnabled = parseBooleanSetting(
    settings.find((s) => s.key === AUTH_MAGIC_LINK_KEY)?.value,
  );

  return { magicLinkEnabled };
});
