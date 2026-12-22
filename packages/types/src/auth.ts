export type ConsentDocumentType = "terms_of_service" | "privacy_policy";

export type AppRole = "admin" | "standard";

export type OrgRole = "owner" | "admin" | "member";

export type ThemePreference = "light" | "dark" | "system";

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

export interface UserProfile {
  id: string;
  organization_id: string | null;
  organization_name: string | null;
  email: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  timezone: string | null;
  theme_preference: ThemePreference;
  app_role: AppRole;
  is_active: boolean;
  deactivated_at: string | null;
  created_at: string;
  updated_at: string;
  org_role: OrgRole;
}

export interface AuthGuardResult {
  profile: UserProfile;
}

export interface RequireRoleOptions {
  redirectTo?: string;
}
