import { createClient } from "@/lib/supabase/server";
import { recordRefusal, type RefusalReason } from "@/lib/audit/record-refusal";
import { failAction } from "@/lib/errors/fail-action";
import { isOutage } from "../../../../supabase/functions/_shared/is-outage.ts";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { actionFail, type ActionError } from "@/lib/actions/types";
import type { UserProfile } from "@repo/types/auth";
import type { DbClient } from "@repo/db/types";

export interface ActiveUserContext {
  supabase: DbClient;
  profile: UserProfile;
}

async function refuse(
  actorId: string,
  attemptedAction: string | undefined,
  reason: Extract<RefusalReason, "deactivated" | "forbidden">,
): Promise<ActionError> {
  if (attemptedAction) {
    await recordRefusal({ actorId, attemptedAction, reason });
  }
  return actionFail(reason);
}

export async function requireActiveUserAction(
  attemptedAdminAction?: string,
): Promise<ActiveUserContext | ActionError> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && isOutage(error)) return failAction("action-guards/get_user", error);
  if (!data.user) return actionFail("auth_required");

  const result = await loadMyProfile(supabase);
  if (!result.ok) {
    return failAction("action-guards/get_my_profile", result.error);
  }
  const profile = result.profile;
  if (!profile.is_active) {
    return refuse(profile.id, attemptedAdminAction, "deactivated");
  }
  return { supabase, profile };
}

export async function requireAdminAction(
  attemptedAction: string,
): Promise<ActiveUserContext | ActionError> {
  const ctx = await requireActiveUserAction(attemptedAction);
  if ("error" in ctx) return ctx;
  if (ctx.profile.app_role !== "admin") {
    return refuse(ctx.profile.id, attemptedAction, "forbidden");
  }
  return ctx;
}
