import type { SupabaseClient } from "@supabase/supabase-js";

import { ADMIN_ROUTES } from "@/lib/routes";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { resolveRedirectByRole } from "@/lib/auth/redirect-by-role";

export async function getAppRoleClaim(supabase: SupabaseClient): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getClaims();
    const role: unknown = data?.claims.app_role;
    return typeof role === "string" ? role : null;
  } catch {
    return null;
  }
}

interface ResolveDestinationParams {
  role: string | null | undefined;
  returnUrl: string;
  supabase: SupabaseClient;
}

export async function resolveDestination({
  role,
  returnUrl,
  supabase,
}: ResolveDestinationParams): Promise<string> {
  if (returnUrl !== DEFAULT_AUTHENTICATED_ROUTE) return returnUrl;

  if (role === "admin") return ADMIN_ROUTES.dashboard;
  if (role) return returnUrl;
  return resolveRedirectByRole(supabase, returnUrl);
}
