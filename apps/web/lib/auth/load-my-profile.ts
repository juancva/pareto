import type { SupabaseClient } from "@supabase/supabase-js";
import { errorDetail } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import { profileSchema } from "@repo/hooks";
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
    return { ok: true, profile: parseReply(profileSchema, data, "get_my_profile") };
  } catch (err) {
    return {
      ok: false,
      reason: "rpc_failed",
      detail: { message: errorDetail(err).message },
    };
  }
}
