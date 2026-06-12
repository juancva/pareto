import type { SupabaseClient } from "@supabase/supabase-js";

import { loadMyProfile } from "@/lib/auth/load-my-profile";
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
 * Never delays login: the 3s timeout is this adapter's policy (composed around the
 * core, which itself never throws). Failures are deliberately silent (ADR-0129) —
 * this runs in the browser, where lib/logging is unavailable anyway.
 */
export async function resolveRedirectByRole(
  supabase: SupabaseClient,
  fallback: string,
): Promise<string> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const loadPromise = loadMyProfile(supabase).then((r) => {
    clearTimeout(timeoutId);
    return r;
  });
  const timeoutPromise = new Promise<null>((resolve) => {
    timeoutId = setTimeout(() => resolve(null), 3_000);
  });
  const result = await Promise.race([loadPromise, timeoutPromise]);
  if (result?.ok && result.profile.app_role === "admin") return ADMIN_ROUTES.dashboard;
  return fallback;
}
