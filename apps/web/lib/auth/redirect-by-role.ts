import type { SupabaseClient } from "@supabase/supabase-js";

import { loadMyProfile } from "@/lib/auth/load-my-profile";
import { ADMIN_ROUTES } from "@/lib/routes";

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
