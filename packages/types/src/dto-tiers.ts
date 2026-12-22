/**
 * DTO tier types for API response shaping.
 *
 * Standard: docs/standards/supabase-rpc-rls.md
 * Convention:
 *   - Ref = Pick (id + 1-2 display fields) for FK references, dropdowns
 *   - Summary = Pick (5-8 fields) for lists, cards, search results
 *   - Detail = Omit infrastructure (new columns auto-included)
 *
 * Each entity documents WHY it has or skips tiers per the decision flow.
 */

import type { Database } from "./database.types";

// ---------------------------------------------------------------------------
// profiles (15+ fields, detail view → Detail only until a caller needs Ref or Summary)
// ---------------------------------------------------------------------------
type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

/** Full profile for detail/settings views. Omit infrastructure fields, add RPC join fields. */
export type ProfileDetail = Omit<
  ProfileRow,
  "created_by" | "updated_by" | "deleted_at" | "deleted_by"
> & {
  organization_name: string | null;
};

// ---------------------------------------------------------------------------
// Skipped entities (with rationale):
//
// organizations: few user-facing fields, only shown as a name via ProfileDetail
// app_settings — key-value store, few fields, no subsetting needed
// system_logs — internal debugging table, never in API responses
// ---------------------------------------------------------------------------
