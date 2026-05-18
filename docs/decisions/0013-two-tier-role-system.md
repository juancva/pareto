---
ID: ADR-0013
TITLE: Two-tier role system — app-level and org-level
AI_CONTEXT: SUPERSEDED by ADR-0028. Load ADR-0028 instead for current role architecture.
DEPENDENCIES:
  - 0011-rls-strategy.md
  - 0012-rename-tenants-to-organizations.md
---

> **Superseded by [ADR-0028](0028-simplify-role-system-inline-org-role.md).** The junction table approach described below was replaced with inline columns on profiles.

# 0013. Two-tier role system — app-level and org-level

**Date:** 2026-03-15
**Status:** Superseded by [ADR-0028](0028-simplify-role-system-inline-org-role.md)

## Context and Problem Statement

The original schema had roles scoped per tenant (each org had its own copy of "admin", "member", "viewer"). This was overengineering for a boilerplate where roles are fixed. Additionally, there was no distinction between a platform admin (who manages the entire app) and an org admin (who manages their organization).

## Considered Options

- **Per-org role definitions** — each org defines its own roles (original design). Flexible but unnecessary for a boilerplate with fixed roles.
- **Single-tier global roles** — one role per user, used everywhere. Simple but cannot distinguish platform admin from org admin.
- **Two-tier system** — app-level role on profiles + org-level roles via join table. Clear separation with minimal complexity.

## Decision

**Implement a two-tier role system:**

1. **App-level role** (`profiles.role`): `admin` (platform admin, can manage all users/orgs) or `standard` (normal user). Stored directly on profiles as a CHECK constraint — no join needed.

2. **Org-level roles** (`user_roles` + `roles` table): `owner` (full org control, can delete org), `admin` (manage members and settings), `member` (standard access). Roles are global definitions (shared across all orgs), assignments are per-org.

**Helper functions:**
- `is_admin()` checks app-level role (`profiles.role = 'admin'`)
- `is_org_admin(org_id)` checks org-level role (owner or admin in that org)

## Consequences

- Clear separation of platform governance vs org governance
- Simple queries for app-level checks (no JOIN needed — just read `profiles.role`)
- Org-level roles are extensible (add roles to global `roles` table, assignments per org)
- Removed `viewer` role (YAGNI for boilerplate — can be added by forked projects)
- Added `owner` role to distinguish org creator from invited admins
- RLS policies use `is_admin()` for platform-wide access and `is_org_admin(p_org_id)` for org-scoped operations
