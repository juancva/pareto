/**
 * Server-side auth guards for use in Server Components and Server Actions.
 *
 * These functions NEVER run in proxy.ts — they require a DB round-trip.
 * proxy.ts stays JWT-only (getClaims). Deactivation and role checks happen here.
 *
 * Usage examples:
 *
 * // Require any authenticated user (JWT check only, no DB call):
 * const claims = await requireAuth();
 *
 * // Require an active, non-deactivated user (DB round-trip via get_my_profile):
 * const { profile } = await requireActiveUser();
 *
 * // Require an active user with admin role:
 * const { profile } = await requireRole("admin");
 */

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AppRole, AuthGuardResult, JwtClaims, RequireRoleOptions, UserProfile } from "./types";

/**
 * Verifies the user is authenticated via JWT claims (no DB call).
 * Redirects to /auth/login if no valid session exists.
 *
 * Use this when you only need to confirm a session exists — not profile data.
 * For deactivation or role checks, use requireActiveUser() or requireRole().
 */
export async function requireAuth(): Promise<JwtClaims> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (!data?.claims) {
    redirect("/auth/login");
  }

  return data.claims;
}

/**
 * Verifies the user is authenticated AND has an active profile (DB round-trip).
 * Redirects to /auth/login?reason=deactivated if is_active === false.
 * Redirects to /auth/login if no profile found (deleted, or session invalid).
 *
 * Use this on any protected page that requires deactivation awareness.
 */
export async function requireActiveUser(): Promise<AuthGuardResult> {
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
      rpcFailed = true;
    } else {
      profile = data as UserProfile;
    }
  } catch {
    // RPC raises ERRCODE 28000 for missing/deleted profiles — treat as unauthenticated.
    rpcFailed = true;
  }

  if (rpcFailed || !profile) {
    redirect("/auth/login");
  }

  if (!profile.is_active) {
    redirect("/auth/login?reason=deactivated");
  }

  return { profile };
}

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

  if (result.profile.role !== role) {
    redirect(options.redirectTo ?? "/");
  }

  return result;
}
