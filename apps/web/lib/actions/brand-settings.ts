"use server";

import { z } from "zod/v4";
import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import type { UserProfile } from "@blueprint/types/auth";
import type { ActionResult } from "./types";

const brandSettingsSchema = z.object({
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  fontFamily: z.string().min(1).max(100),
  borderRadius: z.number().int().min(0).max(16),
  appName: z.string().min(1).max(100),
  logoPath: z.string().max(500).nullable(),
});

/**
 * Server action to persist brand settings via update_brand_settings RPC.
 * Caller must be admin (RPC enforces this).
 * Defense-in-depth: action also verifies admin role before calling the RPC (ADR-0071).
 */
export async function updateBrandSettingsAction(raw: unknown): Promise<ActionResult> {
  const parsed = brandSettingsSchema.safeParse(raw);
  if (!parsed.success) return { success: false, error: "Invalid brand settings." };
  const settings = parsed.data;

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "Authentication required." };

  // Defense-in-depth: verify admin role before RPC (ADR-0071)
  const { data: profile } = await supabase.rpc("get_my_profile");
  if ((profile as UserProfile | null)?.app_role !== "admin") {
    return { success: false, error: "Only admins can update brand settings." };
  }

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
