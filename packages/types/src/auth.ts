export const APP_ROLES = ["admin", "standard"] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const ORG_ROLES = ["owner", "admin", "member"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export type ThemePreference = "light" | "dark" | "system";

export interface UserProfile {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  theme_preference: ThemePreference;
  app_role: AppRole;
  is_active: boolean;
  deactivated_at: string | null;
  created_at: string;
  updated_at: string;
}
