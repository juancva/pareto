"use server";

import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import type { BrandSettings } from "@/types/brand-settings";
import type { ActionResult } from "./types";

/**
 * Server action to persist brand settings via update_brand_settings RPC.
 * Caller must be admin (RPC enforces this).
 */
export async function updateBrandSettingsAction(settings: BrandSettings): Promise<ActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "Authentication required." };

  const { error } = await supabase.rpc("update_brand_settings", {
    p_brand_settings: settings as unknown as Record<string, unknown>,
  });

  if (error) {
    void logError("brand-settings/update", error.message, { code: error.code });

    const userMessage =
      error.code === "42501"
        ? "Only admins can update brand settings."
        : error.code === "22023"
          ? "Invalid brand settings. Check your inputs and try again."
          : "Failed to save brand settings. Please try again.";

    return { success: false, error: userMessage };
  }

  return { success: true };
}
