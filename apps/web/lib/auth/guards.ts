/**
 * Server-side auth guards — never run in proxy.ts (proxy stays JWT-only via getClaims).
 * All guards require a DB round-trip.
 */

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import type { AppRole, AuthGuardResult, RequireRoleOptions } from "@repo/types/auth";

/**
 * Verifies the user is authenticated AND has an active profile (DB round-trip).
 * Redirects to /login?reason=deactivated if is_active === false.
 * Redirects to /login if no profile found (deleted, or session invalid).
 *
 * Use this on any protected page that requires deactivation awareness.
 */
export const requireActiveUser = cache(async (): Promise<AuthGuardResult> => {
  const supabase = await createClient();

  // IMPORTANT: never call redirect() inside a try block — Next.js redirect()
  // throws NEXT_REDIRECT internally and a catch-all would swallow it.
  // loadMyProfile never throws, so no try block is needed here.
  const result = await loadMyProfile(supabase);

  if (!result.ok) {
    // rpc_failed and no_profile both mean unauthenticated (incl. ERRCODE 28000).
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

/**
 * Verifies the user is authenticated, active, and has the required role.
 * Calls requireActiveUser() first (includes deactivation check), then checks role.
 * Redirects to options.redirectTo (default: DEFAULT_AUTHENTICATED_ROUTE) if role does not match.
 *
 * Usage:
 *   const { profile } = await requireRole("admin");
 *   const { profile } = await requireRole("admin", { redirectTo: "/portal/profile" });
 */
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
