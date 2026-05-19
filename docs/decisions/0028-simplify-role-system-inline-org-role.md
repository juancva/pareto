---
ID: ADR-0028
TITLE: Simplify role system, inline org_role on profiles
AI_CONTEXT: Load when discussing roles, permissions, org_role, app_role, or authorization architecture. Supersedes ADR-0013.
DEPENDENCIES:
  - archive/0013-two-tier-role-system.md
  - 0003-multi-tenant-in-phase-one.md
---

# 0028. Simplify role system: inline org_role on profiles

**Status:** accepted
**Date:** 2026-03-28
**Supersedes:** ADR-0013

## Context

ADR-0013 established a two-tier role system using three database objects:
- `profiles.role` column for app-level roles (admin, standard)
- `roles` table with 3 hardcoded rows (owner, admin, member)
- `user_roles` junction table for org-level role assignments

This design had several problems:
1. **Naming ambiguity:** `profiles.role` and the `roles` table both used "role" without scope qualification.
2. **Over-engineering:** The junction table supports multiple roles per user per org, but roles are hierarchical (owner > admin > member). A user never holds multiple org-level roles simultaneously.
3. **Unnecessary indirection:** The `roles` definition table added a JOIN for 3 values that never change at runtime.
4. **Query complexity:** `is_org_admin()` required a 3-table JOIN (user_roles + roles + profiles). `get_organization_members()` used a correlated subquery per row.

No production data exists in these tables (project is pre-launch).

## Decision

Collapse the 3-table system into 2 columns on `profiles`:

```sql
profiles.app_role  text NOT NULL DEFAULT 'standard' CHECK (app_role IN ('admin', 'standard'))
profiles.org_role  text NOT NULL DEFAULT 'member'   CHECK (org_role IN ('owner', 'admin', 'member'))
```

Drop `roles` and `user_roles` tables entirely.

Replace `assign_role()` + `revoke_role()` with a single `update_member_role(p_user_id, p_new_role, p_org_id)` function that directly updates `profiles.org_role`.

## Consequences

**Positive:**
- Queries are simpler: `is_org_admin()` reads one table instead of three.
- No ambiguity: `app_role` and `org_role` are self-documenting column names.
- Fewer objects to maintain (2 tables dropped, 2 functions consolidated into 1).
- `protect_profile_fields()` trigger guards both role columns from direct PostgREST modification.

**Negative:**
- If multi-org per user is needed later (P2 invitations feature), a new junction table will be required. This is an intentional YAGNI tradeoff: build the junction table when the feature actually ships, with the benefit of real requirements to inform its design.
- The `org_role` column on `profiles` ties one user to one org. This matches the current `auto_create_profile()` flow (one org per user on signup).

**Migration:** `supabase/migrations/20260328174637_simplify_roles.sql`
