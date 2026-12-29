import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SESSION_ENDED } from "@repo/db/errors";
import { failPage } from "@/lib/errors/fail-page";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import type { AppRole, UserProfile } from "@repo/types/auth";

interface AuthGuardResult {
  profile: UserProfile;
}

const REFUSED_BY_DATABASE = "42501";

async function requireSession(
  supabase: Awaited<ReturnType<typeof createClient>>,
  returnUrl?: string,
): Promise<void> {
  const { data } = await supabase.auth.getClaims();
  if (!data) redirect(authPageHref("/login", returnUrl));
}

function refuseWithoutProfile(cause: unknown, returnUrl?: string): never {
  const failure = failPage("auth/guards", cause);
  if (SESSION_ENDED.has(failure.code)) {
    redirect(authPageHref("/login", returnUrl, "session-ended"));
  }
  throw failure;
}

export const requireActiveUser = cache(async (returnUrl?: string): Promise<AuthGuardResult> => {
  const supabase = await createClient();

  const result = await loadMyProfile(supabase);

  if (!result.ok) {
    if (result.detail?.code === REFUSED_BY_DATABASE) await requireSession(supabase, returnUrl);
    refuseWithoutProfile(result.detail ?? result.reason, returnUrl);
  }

  if (!result.profile.is_active) {
    redirect(authPageHref("/login", null, "deactivated"));
  }

  return { profile: result.profile };
});

export async function requireRole(role: AppRole): Promise<AuthGuardResult> {
  const result = await requireActiveUser();

  if (result.profile.app_role !== role) {
    redirect(DEFAULT_AUTHENTICATED_ROUTE);
  }

  return result;
}
