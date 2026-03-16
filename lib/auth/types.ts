/**
 * Auth types shared across guards and Server Components.
 * All types are derived from the DB schema — update here when schema changes.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * JWT claims shape returned by supabase.auth.getClaims().
 * Derived from the library return type to stay in sync automatically.
 */
export type JwtClaims = NonNullable<
  NonNullable<Awaited<ReturnType<SupabaseClient["auth"]["getClaims"]>>["data"]>["claims"]
>;

/** Application-level roles stored in profiles.role column. */
export type AppRole = "admin" | "standard";

/** Shape returned by the get_my_profile() RPC (camelCase after JSON parse). */
export interface UserProfile {
  id: string;
  organization_id: string | null;
  email: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  timezone: string | null;
  role: AppRole;
  is_active: boolean;
  onboarding_completed_at: string | null;
  deactivated_at: string | null;
  created_at: string;
  updated_at: string;
  org_roles: string[];
}

/** Result shape returned by auth guard functions (non-redirecting path). */
export interface AuthGuardResult {
  profile: UserProfile;
}

/** Options for requireRole(). */
export interface RequireRoleOptions {
  /** URL to redirect to if the role check fails. Defaults to "/". */
  redirectTo?: string;
}
