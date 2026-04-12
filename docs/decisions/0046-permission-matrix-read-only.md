---
ID: ADR-0046
TITLE: Permission Matrix as Read-Only Reference Table
AI_CONTEXT: Load when building admin settings roles/permissions UI or considering RBAC schema changes
DEPENDENCIES:
  - decisions/0038-navigation-pattern-tabs-for-settings.md
  - decisions/0044-app-shell-dashboard-01-portal-routing.md
ticket:
---

# 0046. Permission Matrix as Read-Only Reference Table

**Date:** 2026-03-29
**Status:** accepted

## Context and Problem Statement

Phase 9 design research proposed a Permission Matrix UI (Table + Checkbox per cell) for the Admin Settings Roles/Permissions tab. The original spec implied a live configuration UI where admins toggle permissions per role.

However, Blueprint's current DB schema stores roles directly on the `profiles` table (`app_role: admin/standard`, `org_role: owner/admin/member`). There is no permissions junction table (`role_permissions`), no `permissions` enum table, and no RPC to update granular permissions. Authorization is enforced through RLS policies, not through DB-driven permission flags.

A live permission matrix UI would have nothing to write to.

## Considered Options

- **Read-only reference table:** Display what each role can do based on hardcoded RLS policy descriptions. No writes, no junction table needed. Admins see the permission model; they cannot change it from the UI.
- **Live CRUD matrix:** Create `permissions` and `role_permissions` tables, migration, RPCs, and a UI that toggles checkboxes to grant/revoke permissions. Full RBAC system.
- **Defer entirely:** Ship Roles/Permissions tab without any content. Add when a fork needs it.

## Decision Outcome

**Chosen:** Read-only reference table.

The boilerplate ships a read-only permission matrix showing what each role (owner, admin, member, standard) can do. Permissions are described as human-readable strings derived from RLS policy intent (e.g., "View all users", "Edit own profile", "Delete any record"). The table uses Badge for role names, Tooltip on column headers, and a note explaining that permissions are code-driven.

Forks that need live RBAC must:

1. Create a `permissions` table and `role_permissions` junction table
2. Build RPCs for permission CRUD
3. Update RLS policies to check the junction table
4. Convert the read-only table to an interactive matrix

### Consequences

- Zero additional DB schema for the boilerplate (no migration complexity)
- Admins understand the permission model without reading code
- No risk of permission drift between UI state and actual RLS enforcement
- Forks that need granular RBAC have a clear upgrade path documented
- The Roles/Permissions tab ships with useful content (not empty)
