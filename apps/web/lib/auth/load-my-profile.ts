import type { SupabaseClient } from "@supabase/supabase-js";
import type { UserProfile } from "@repo/types/auth";

export type LoadMyProfileResult =
  | { ok: true; profile: UserProfile }
  | { ok: false; reason: "rpc_failed" | "no_profile"; detail?: { message: string; code?: string } };

export async function loadMyProfile(supabase: SupabaseClient): Promise<LoadMyProfileResult> {
  try {
    const { data, error } = await supabase.rpc("get_my_profile");

    if (error) {
      return {
        ok: false,
        reason: "rpc_failed",
        detail: { message: error.message, code: error.code },
      };
    }
    if (!data) {
      return {
        ok: false,
        reason: "no_profile",
        detail: { message: "get_my_profile returned no data" },
      };
    }
    const profile = data as UserProfile;
    if (typeof profile.is_active !== "boolean") {
      return {
        ok: false,
        reason: "rpc_failed",
        detail: { message: "get_my_profile returned a profile without is_active" },
      };
    }
    return { ok: true, profile };
  } catch (err) {
    return {
      ok: false,
      reason: "rpc_failed",
      detail: { message: err instanceof Error ? err.message : String(err) },
    };
  }
}
