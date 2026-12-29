import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SESSION_ENDED } from "@repo/db/errors";
import { failPage } from "@/lib/errors/fail-page";
import { isOutage } from "../../../../supabase/functions/_shared/is-outage.ts";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import type { AppRole, UserProfile } from "@repo/types/auth";

interface AuthGuardResult {
  profile: UserProfile;
}

const REFUSED_BY_DATABASE = "42501";

async function requireSession(supabase: Awaited<ReturnType<typeof createClient>>): Promise<void> {
  const { data, error } = await supabase.auth.getClaims();
  if (error && isOutage(error)) throw failPage("auth/guards", error);
  if (!data) redirect("/login");
}

function refuseWithoutProfile(cause: unknown, returnUrl?: string): never {
  const failure = failPage("auth/guards", cause);
  if (SESSION_ENDED.has(failure.code)) {
    const back = returnUrl && `&return-url=${encodeURIComponent(returnUrl)}`;
    redirect(`/login?reason=session-ended${back ?? ""}`);
  }
  throw failure;
}

export const requireActiveUser = cache(async (returnUrl?: string): Promise<AuthGuardResult> => {
  const supabase = await createClient();

  const result = await loadMyProfile(supabase);

  if (!result.ok) {
    if (result.detail?.code === REFUSED_BY_DATABASE) await requireSession(supabase);
    refuseWithoutProfile(result.detail ?? result.reason, returnUrl);
  }

  if (!result.profile.is_active) {
    redirect("/login?reason=deactivated");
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
