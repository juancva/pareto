"use server";

import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import type { ActionResult } from "./types";

/**
 * Mark the current user's onboarding as complete via complete_onboarding RPC.
 * Safe to call multiple times (RPC is idempotent).
 */
export async function completeOnboardingAction(): Promise<ActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "Authentication required." };

  const { error } = await supabase.rpc("complete_onboarding");

  if (error) {
    void logError("onboarding/complete", error.message, { code: error.code });
    return { success: false, error: "Failed to complete onboarding. Please try again." };
  }

  return { success: true };
}
