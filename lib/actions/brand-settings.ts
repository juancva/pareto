"use server";

import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import type { BrandSettings } from "@/types/brand-settings";

interface ActionResult {
  success: boolean;
  error?: string;
}

/**
 * Server action to persist brand settings via update_brand_settings RPC.
 * Caller must be admin (RPC enforces this).
 */
export async function updateBrandSettingsAction(settings: BrandSettings): Promise<ActionResult> {
  const supabase = await createClient();

  const { error } = await supabase.rpc("update_brand_settings", {
    p_brand_settings: settings as unknown as Record<string, unknown>,
  });

  if (error) {
    void logError("brand-settings/update", error.message, { code: error.code });
    return { success: false, error: error.message };
  }

  return { success: true };
}
