import type { SupabaseClient } from "@supabase/supabase-js";

import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { ADMIN_ROUTES } from "@/lib/routes";

export function homeOfRole(role: unknown): string {
  return role === "admin" ? ADMIN_ROUTES.dashboard : DEFAULT_AUTHENTICATED_ROUTE;
}

export async function resolveDestination(
  supabase: SupabaseClient,
  pageAskedFor: string | null,
  reportUnreadRole: (error: unknown) => void,
): Promise<string> {
  if (pageAskedFor) return pageAskedFor;
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (error) throw error;
    return homeOfRole(data?.claims.app_role);
  } catch (error) {
    reportUnreadRole(error);
    return DEFAULT_AUTHENTICATED_ROUTE;
  }
}
