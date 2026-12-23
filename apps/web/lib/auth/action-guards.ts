import type { SupabaseClient, User } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";
import { recordRefusal, type RefusalReason } from "@/lib/audit/record-refusal";
import { failAction } from "@/lib/errors/fail-action";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { actionFail, type ActionError } from "@/lib/actions/types";
import type { AppRole, UserProfile } from "@repo/types/auth";
import type { Database } from "@repo/types";

type SupabaseServerClient = SupabaseClient<Database>;

export interface AuthContext {
  user: User;
  supabase: SupabaseServerClient;
}

export interface ActiveUserContext extends AuthContext {
  profile: UserProfile;
}

function isOutage({ status }: { status?: number }): boolean {
  const neverAnswered = status === 0;
  return neverAnswered || (status !== undefined && status >= 500);
}

export async function requireAuthAction(): Promise<AuthContext | ActionError> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error && isOutage(error)) return failAction("action-guards/get_user", error);
  if (!user) return actionFail("auth_required");
  return { user, supabase };
}

async function refuse(
  user: User,
  attemptedAction: string | undefined,
  reason: Extract<RefusalReason, "deactivated" | "forbidden">,
): Promise<ActionError> {
  if (attemptedAction) {
    await recordRefusal({ actorId: user.id, attemptedAction, reason });
  }
  return actionFail(reason);
}

export async function requireActiveUserAction(
  attemptedAdminAction?: string,
): Promise<ActiveUserContext | ActionError> {
  const auth = await requireAuthAction();
  if ("error" in auth) return auth;

  const result = await loadMyProfile(auth.supabase);
  if (!result.ok) {
    return failAction("action-guards/get_my_profile", result.detail ?? result.reason);
  }
  const profile = result.profile;
  if (!profile.is_active) {
    return refuse(auth.user, attemptedAdminAction, "deactivated");
  }
  return { ...auth, profile };
}

export async function requireRoleAction(
  role: AppRole,
  attemptedAction: string,
): Promise<ActiveUserContext | ActionError> {
  const ctx = await requireActiveUserAction(attemptedAction);
  if ("error" in ctx) return ctx;
  if (ctx.profile.app_role !== role) {
    return refuse(ctx.user, attemptedAction, "forbidden");
  }
  return ctx;
}

export const requireAdminAction = (
  attemptedAction: string,
): Promise<ActiveUserContext | ActionError> => requireRoleAction("admin", attemptedAction);
