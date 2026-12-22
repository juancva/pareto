import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppError, type AppErrorCode } from "@repo/db/errors";
import { failAction } from "@/lib/errors/fail-action";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import type { AppRole, AuthGuardResult, RequireRoleOptions } from "@repo/types/auth";

const SESSION_ENDED: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "auth_required",
  "not_found",
]);

function refuseWithoutProfile(cause: unknown): never {
  const { code, reference } = failAction("auth/guards", cause).error;
  if (SESSION_ENDED.has(code)) redirect("/login?reason=session-ended");

  const refusal = new AppError(code, { cause, reference });
  throw Object.assign(refusal, { digest: reference ?? code });
}

export const requireActiveUser = cache(async (): Promise<AuthGuardResult> => {
  const supabase = await createClient();

  const result = await loadMyProfile(supabase);

  if (!result.ok) refuseWithoutProfile(result.detail ?? result.reason);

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
