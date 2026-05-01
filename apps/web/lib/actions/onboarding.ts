"use server";

import { withAction } from "@/lib/actions/with-action";

/**
 * Mark the current user's onboarding as complete via complete_onboarding RPC.
 * Safe to call multiple times (RPC is idempotent).
 */
export async function completeOnboardingAction() {
  return withAction("onboarding.complete", { guard: "auth" }, async ({ supabase }) => {
    const { error } = await supabase.rpc("complete_onboarding");
    if (error) throw error;
    return null;
  });
}
