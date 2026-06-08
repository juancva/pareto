import type { SupabaseClient } from "@supabase/supabase-js";

import { ADMIN_ROUTES } from "@/lib/routes";

/**
 * Resolves the post-login redirect URL based on the user's role via a DB round-trip.
 *
 * ADR-0129: this is the FALLBACK path. The happy path reads `app_role` from the JWT
 * claim (resolveDestination + getAppRoleClaim, zero round-trip). This RPC lookup runs
 * only when the claim is absent or stale (a fork without the custom access token hook
 * enabled), keeping role routing correct as an optimization-not-dependency.
 *
 * Returns the admin route if user is admin, otherwise the provided fallback.
 * Never throws: returns fallback on any error or timeout.
 */
export async function resolveRedirectByRole(
  supabase: SupabaseClient,
  fallback: string,
): Promise<string> {
  try {
    let timeoutId: ReturnType<typeof setTimeout>;
    const rpcPromise = supabase.rpc("get_my_profile").then((r) => {
      clearTimeout(timeoutId);
      return r;
    });
    const timeoutPromise = new Promise<null>((resolve) => {
      timeoutId = setTimeout(() => resolve(null), 3_000);
    });
    const result = await Promise.race([rpcPromise, timeoutPromise]);
    const profile = result && "data" in result ? result.data : null;
    const role = (profile as { app_role?: string } | null)?.app_role;
    if (role === "admin") return ADMIN_ROUTES.dashboard;
  } catch {
    // Non-critical: fall through to fallback on timeout or error
  }
  return fallback;
}
