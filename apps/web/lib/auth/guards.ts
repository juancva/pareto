import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import type { AppRole, AuthGuardResult, RequireRoleOptions } from "@repo/types/auth";

export const requireActiveUser = cache(async (): Promise<AuthGuardResult> => {
  const supabase = await createClient();

  const result = await loadMyProfile(supabase);

  if (!result.ok) {
    void logError("auth/guards", result.detail?.message ?? result.reason, {
      code: result.detail?.code,
    });
    redirect("/login");
  }

  if (!result.profile.is_active) {
    redirect("/login?reason=deactivated");
  }

  return { profile: result.profile };
});

export async function requireRole(
  role: AppRole,
  options: RequireRoleOptions = {},
): Promise<AuthGuardResult> {
  const result = await requireActiveUser();

  if (result.profile.app_role !== role) {
    redirect(options.redirectTo ?? DEFAULT_AUTHENTICATED_ROUTE);
  }

  return result;
}
