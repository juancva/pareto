import type { SupabaseClient, User } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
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

export async function requireAuthAction(): Promise<AuthContext | ActionError> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return actionFail("auth_required", "You must be signed in.");
  return { user, supabase };
}

export async function requireActiveUserAction(): Promise<ActiveUserContext | ActionError> {
  const auth = await requireAuthAction();
  if ("error" in auth) return auth;

  const result = await loadMyProfile(auth.supabase);
  if (!result.ok) {
    void logError("action-guards/get_my_profile", result.detail?.message ?? result.reason, {
      code: result.detail?.code,
    });
    return actionFail("auth_required", "Could not load your profile.");
  }
  const profile = result.profile;
  if (!profile.is_active) {
    return actionFail("deactivated", "Your account is deactivated.");
  }
  return { ...auth, profile };
}

export async function requireRoleAction(role: AppRole): Promise<ActiveUserContext | ActionError> {
  const ctx = await requireActiveUserAction();
  if ("error" in ctx) return ctx;
  if (ctx.profile.app_role !== role) {
    return actionFail("forbidden", "You do not have permission to perform this action.");
  }
  return ctx;
}

export const requireAdminAction = (): Promise<ActiveUserContext | ActionError> =>
  requireRoleAction("admin");
