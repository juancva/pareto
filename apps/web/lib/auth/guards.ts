import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SESSION_ENDED } from "@repo/db/errors";
import type { DbClient } from "@repo/db/types";
import { failPage } from "@/lib/errors/fail-page";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { hasFullName } from "@/lib/auth/has-full-name";
import { isOutage } from "../../../../supabase/functions/_shared/is-outage.ts";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { DEFAULT_AUTHENTICATED_ROUTE, validateRedirectUrl } from "@/lib/auth/redirect";
import { REQUESTED_PAGE_HEADER } from "@/lib/auth/routes";
import { WELCOME_ROUTE } from "@/lib/routes";
import type { UserProfile } from "@repo/hooks";
import type { AppRole } from "@repo/types/auth";

interface AuthGuardResult {
  profile: UserProfile;
}

const REFUSED_BY_DATABASE = "42501";

async function requestedPage(): Promise<string | null> {
  return validateRedirectUrl((await headers()).get(REQUESTED_PAGE_HEADER));
}

async function requireSession(supabase: DbClient): Promise<void> {
  const { data, error } = await supabase.auth.getClaims();
  if (error && isOutage(error)) throw failPage("auth/guards", error);
  if (!data) redirect(authPageHref("/login", await requestedPage()));
}

async function refuseWithoutProfile(cause: unknown): Promise<never> {
  const failure = failPage("auth/guards", cause);
  if (SESSION_ENDED.has(failure.code)) {
    redirect(authPageHref("/login", await requestedPage(), "session-ended"));
  }
  throw failure;
}

export const requireActiveUserEvenUnnamed = cache(async (): Promise<AuthGuardResult> => {
  const supabase = await createClient();

  const result = await loadMyProfile(supabase);

  if (!result.ok) {
    if (result.error.code === REFUSED_BY_DATABASE) await requireSession(supabase);
    return refuseWithoutProfile(result.error);
  }

  if (!result.profile.is_active) {
    redirect(authPageHref("/login", null, "deactivated"));
  }

  return { profile: result.profile };
});

export async function requireActiveUser(): Promise<AuthGuardResult> {
  const result = await requireActiveUserEvenUnnamed();
  if (!hasFullName(result.profile)) redirect(authPageHref(WELCOME_ROUTE, await requestedPage()));
  return result;
}

export async function requireRole(role: AppRole): Promise<AuthGuardResult> {
  const result = await requireActiveUser();

  if (result.profile.app_role !== role) {
    redirect(DEFAULT_AUTHENTICATED_ROUTE);
  }

  return result;
}
