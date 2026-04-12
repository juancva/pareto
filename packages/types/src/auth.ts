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

/** Legal document types for consent recording. SSoT: DB CHECK constraint in user_consents table. */
export type ConsentDocumentType = "terms_of_service" | "privacy_policy";

/** Application-level roles stored in profiles.app_role column. */
export type AppRole = "admin" | "standard";

/** Organization-level roles stored in profiles.org_role column. */
export type OrgRole = "owner" | "admin" | "member";

/** Raw RPC response from get_my_profile() (snake_case). Transformed to Profile DTO in use-profile.ts. */
export interface UserProfile {
  id: string;
  organization_id: string | null;
  organization_name: string | null;
  email: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  timezone: string | null;
  app_role: AppRole;
  is_active: boolean;
  onboarding_completed_at: string | null;
  deactivated_at: string | null;
  created_at: string;
  updated_at: string;
  org_role: OrgRole;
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
