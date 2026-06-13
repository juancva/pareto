import type { SupabaseClient } from "@supabase/supabase-js";

import { ADMIN_ROUTES } from "@/lib/routes";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { resolveRedirectByRole } from "@/lib/auth/redirect-by-role";

/**
 * Reads the `app_role` JWT claim injected by the custom access token hook (ADR-0129).
 * Returns null when the claim is absent (a fork without the hook enabled, or a stale
 * token), never throws. The claim is an OPTIMIZATION: a null here degrades to the DB
 * round-trip in resolveDestination, not a failure.
 */
export async function getAppRoleClaim(supabase: SupabaseClient): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getClaims();
    const role = (data?.claims as { app_role?: string } | undefined)?.app_role;
    return role ?? null;
  } catch {
    return null;
  }
}

interface ResolveDestinationParams {
  /** The `app_role` JWT claim, or null/undefined when absent or stale (see getAppRoleClaim). */
  role: string | null | undefined;
  /** Return URL already passed through validateRedirectUrl (safe relative path). */
  returnUrl: string;
  /** Used only for the DB fallback when the claim is absent. */
  supabase: SupabaseClient;
}

/**
 * Single post-login destination resolver shared by all auth paths (password, OAuth, OTP).
 * ADR-0129.
 *
 * Routing rules:
 * 1. An explicit, non-default return-url is an intentional destination — respect it as-is.
 *    (The only case where role does NOT override the return-url.)
 * 2. Otherwise (no return-url, or the proxy injected the DEFAULT route as return-url),
 *    resolve by role. This fixes the bug where login-form's `hasExplicitReturn` gate
 *    skipped role resolution whenever the proxy injected `return-url=/portal/dashboard`.
 *
 * Role source priority (optimization, not hard dependency):
 * - JWT claim present → use it directly, zero round-trip.
 * - Claim absent/stale → fall back to resolveRedirectByRole (the DB lookup).
 * Fail-safe: an absent claim is never treated as admin; it degrades to the DB check,
 * and the server-side requireRole floor remains the correctness boundary regardless.
 */
export async function resolveDestination({
  role,
  returnUrl,
  supabase,
}: ResolveDestinationParams): Promise<string> {
  // Rule 1: an explicit non-default return-url wins.
  if (returnUrl !== DEFAULT_AUTHENTICATED_ROUTE) return returnUrl;

  // Rule 2: resolve by role. Prefer the claim; degrade to the DB lookup when absent.
  if (role === "admin") return ADMIN_ROUTES.dashboard;
  if (role) return returnUrl; // known non-admin role → default route, no round-trip
  return resolveRedirectByRole(supabase, returnUrl);
}
