import { errorDetail } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";
import type { DbClient } from "@repo/db/types";
import { profileSchema } from "@repo/hooks";
import type { UserProfile } from "@repo/types/auth";

export type LoadMyProfileResult =
  { ok: true; profile: UserProfile } | { ok: false; error: { message: string; code?: string } };

export async function loadMyProfile(supabase: DbClient): Promise<LoadMyProfileResult> {
  try {
    const { data, error } = await supabase.rpc("get_my_profile");
    if (error) return { ok: false, error: { message: error.message, code: error.code } };
    return { ok: true, profile: parseReply(profileSchema, data, "get_my_profile") };
  } catch (err) {
    return { ok: false, error: { message: errorDetail(err).message } };
  }
}
