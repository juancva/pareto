/**
 * DTO tier types for API response shaping.
 *
 * Standard: agent-os/standards/global/response-shaping.md
 * Convention:
 *   - Ref = Pick (id + 1-2 display fields) for FK references, dropdowns
 *   - Summary = Pick (5-8 fields) for lists, cards, search results
 *   - Detail = Omit infrastructure (new columns auto-included)
 *
 * Each entity documents WHY it has or skips tiers per the decision flow.
 */

import type { Database } from "@/types/database.types";

// ---------------------------------------------------------------------------
// profiles (15+ fields, FK target, list + detail views → all 3 tiers)
// ---------------------------------------------------------------------------
type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

/** Minimal reference for avatars, mentions, FK displays. */
export type ProfileRef = Pick<
  ProfileRow,
  "id" | "first_name" | "last_name" | "avatar_url"
>;

/** List/card view: identity + status + membership info. */
export type ProfileSummary = Pick<
  ProfileRow,
  | "id"
  | "first_name"
  | "last_name"
  | "avatar_url"
  | "email"
  | "role"
  | "is_active"
  | "organization_id"
  | "created_at"
>;

/** Full profile for detail/settings views. Omit infrastructure fields. */
export type ProfileDetail = Omit<
  ProfileRow,
  "created_by" | "updated_by" | "deleted_at" | "deleted_by"
>;

// ---------------------------------------------------------------------------
// organizations (4 user-facing fields, appears as FK in profiles → Ref only)
// Decision: too few fields for Summary/Detail split
// ---------------------------------------------------------------------------
type OrganizationRow = Database["public"]["Tables"]["organizations"]["Row"];

/** Org reference for profile cards, dropdowns, breadcrumbs. */
export type OrgRef = Pick<OrganizationRow, "id" | "name" | "slug">;

// ---------------------------------------------------------------------------
// roles (lookup table, 3 user-facing fields → Ref only)
// Decision: lookup tables rarely need Summary/Detail
// ---------------------------------------------------------------------------
type RoleRow = Database["public"]["Tables"]["roles"]["Row"];

/** Role reference for dropdowns, permission displays. */
export type RoleRef = Pick<RoleRow, "id" | "slug" | "name">;

// ---------------------------------------------------------------------------
// Skipped entities (with rationale):
//
// user_roles — junction table, never returned directly to UI
// app_settings — key-value store, few fields, no subsetting needed
// system_logs — internal debugging table, never in API responses
// ---------------------------------------------------------------------------
