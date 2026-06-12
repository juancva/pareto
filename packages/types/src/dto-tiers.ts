/**
 * DTO tier types for API response shaping.
 *
 * Standard: .claude/skills/project-standards/reference/supabase-rpc-rls.md
 * Convention:
 *   - Ref = Pick (id + 1-2 display fields) for FK references, dropdowns
 *   - Summary = Pick (5-8 fields) for lists, cards, search results
 *   - Detail = Omit infrastructure (new columns auto-included)
 *
 * Each entity documents WHY it has or skips tiers per the decision flow.
 */

import type { Database } from "./database.types";

// ---------------------------------------------------------------------------
// profiles (15+ fields, FK target, list + detail views → all 3 tiers)
// ---------------------------------------------------------------------------
type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

/** Minimal reference for avatars, mentions, FK displays. */
export type ProfileRef = Pick<ProfileRow, "id" | "first_name" | "last_name" | "avatar_url">;

/** List/card view: identity + status + membership info. */
export type ProfileSummary = Pick<
  ProfileRow,
  | "id"
  | "first_name"
  | "last_name"
  | "avatar_url"
  | "email"
  | "app_role"
  | "org_role"
  | "is_active"
  | "organization_id"
  | "created_at"
>;

/** Full profile for detail/settings views. Omit infrastructure fields, add RPC join fields. */
export type ProfileDetail = Omit<
  ProfileRow,
  "created_by" | "updated_by" | "deleted_at" | "deleted_by"
> & {
  organization_name: string | null;
};

// ---------------------------------------------------------------------------
// organizations (4 user-facing fields, appears as FK in profiles → Ref only)
// Decision: too few fields for Summary/Detail split
// ---------------------------------------------------------------------------
type OrganizationRow = Database["public"]["Tables"]["organizations"]["Row"];

/** Org reference for profile cards, dropdowns, breadcrumbs. */
export type OrgRef = Pick<OrganizationRow, "id" | "name" | "slug">;

// ---------------------------------------------------------------------------
// Skipped entities (with rationale):
//
// app_settings — key-value store, few fields, no subsetting needed
// system_logs — internal debugging table, never in API responses
// ---------------------------------------------------------------------------
