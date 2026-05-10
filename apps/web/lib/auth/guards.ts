/**
 * Server-side auth guards — never run in proxy.ts (proxy stays JWT-only via getClaims).
 * All guards require a DB round-trip; use requireAuth() when only session presence is needed.
 */

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";
import type {
  AppRole,
  AuthGuardResult,
  JwtClaims,
  RequireRoleOptions,
  UserProfile,
} from "@pareto/types/auth";

/**
 * Verifies the user is authenticated via JWT claims (no DB call).
 * Redirects to /login if no valid session exists.
 *
 * Use this when you only need to confirm a session exists — not profile data.
 * For deactivation or role checks, use requireActiveUser() or requireRole().
 */
// JWT-only, no DB cost: not wrapped in React.cache() since it adds no network overhead.
export async function requireAuth(): Promise<JwtClaims> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (!data?.claims) {
    redirect("/login");
  }

  return data.claims;
}

/**
 * Verifies the user is authenticated AND has an active profile (DB round-trip).
 * Redirects to /login?reason=deactivated if is_active === false.
 * Redirects to /login if no profile found (deleted, or session invalid).
 *
 * Use this on any protected page that requires deactivation awareness.
 */
export const requireActiveUser = cache(async (): Promise<AuthGuardResult> => {
  const supabase = await createClient();

  // IMPORTANT: do not call redirect() inside the try block.
  // Next.js redirect() throws a NEXT_REDIRECT error internally — a catch-all
  // would swallow it and execute the wrong redirect destination.
  let profile: UserProfile | null = null;
  let rpcFailed = false;

  try {
    const { data, error } = await supabase.rpc("get_my_profile");
    // Supabase client errors (network, etc.) — treat as unauthenticated
    if (error || !data) {
      // Forensic context for the "silent logout on admin mutation" investigation.
      // Captures whether sb-* cookies were present and which JWT-related claim
      // information the proxy.ts getClaims() saw at the time of failure.
      const cookieStore = await cookies();
      const sbCookies = cookieStore
        .getAll()
        .filter((c) => c.name.startsWith("sb-"))
        .map((c) => c.name);
      const { data: claimData } = await supabase.auth.getClaims();
      void logError("auth/guards", error?.message ?? "get_my_profile returned no data", {
        code: error?.code,
        sb_cookies_present: sbCookies,
        sb_cookie_count: sbCookies.length,
        has_claims: !!claimData?.claims,
        claims_sub: claimData?.claims?.sub ?? null,
      });
      rpcFailed = true;
    } else {
      profile = data as UserProfile;
    }
  } catch (err) {
    // RPC raises ERRCODE 28000 for missing/deleted profiles — treat as unauthenticated.
    void logError("auth/guards", err instanceof Error ? err.message : String(err));
    rpcFailed = true;
  }

  if (rpcFailed || !profile) {
    redirect("/login");
  }

  if (!profile.is_active) {
    redirect("/login?reason=deactivated");
  }

  return { profile };
});

/**
 * Verifies the user is authenticated, active, and has the required role.
 * Calls requireActiveUser() first (includes deactivation check), then checks role.
 * Redirects to options.redirectTo (default: "/") if role does not match.
 *
 * Usage:
 *   const { profile } = await requireRole("admin");
 *   const { profile } = await requireRole("admin", { redirectTo: "/dashboard" });
 */
export async function requireRole(
  role: AppRole,
  options: RequireRoleOptions = {},
): Promise<AuthGuardResult> {
  const result = await requireActiveUser();

  if (result.profile.app_role !== role) {
    redirect(options.redirectTo ?? "/");
  }

  return result;
}
