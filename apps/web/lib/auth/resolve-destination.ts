import type { SupabaseClient } from "@supabase/supabase-js";

import { ADMIN_ROUTES } from "@/lib/routes";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";

async function isAdminByClaim(supabase: SupabaseClient): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getClaims();
    return data?.claims.app_role === "admin";
  } catch {
    return false;
  }
}

export async function resolveDestination(
  supabase: SupabaseClient,
  returnUrl: string,
): Promise<string> {
  if (returnUrl !== DEFAULT_AUTHENTICATED_ROUTE) return returnUrl;
  return (await isAdminByClaim(supabase)) ? ADMIN_ROUTES.dashboard : returnUrl;
}
