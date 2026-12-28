import { logger } from "./logger.ts";
import { createServiceClient } from "./supabase-client.ts";

export type PublicSetting = { key: string; value: unknown };

export async function loadPublicSettings(): Promise<PublicSetting[]> {
  const { data, error } = await createServiceClient().rpc("get_public_app_settings");
  if (error) {
    logger.error("public-settings", "settings could not be read, using the defaults", {
      error: error.message,
    });
  }
  return data ?? [];
}
