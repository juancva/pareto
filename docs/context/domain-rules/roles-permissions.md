---
TITLE: Roles and Permissions
AI_CONTEXT: Load when implementing RBAC, role hierarchy, or RLS policies.
DEPENDENCIES:
  - ../../architecture/technical-inventory/db-functions.md
TECH: [domain]
STATUS: active
---

# Roles and Permissions

## Two-Tier Role System

### App-level roles (`profiles.role` column)

| Role | Purpose |
|------|---------|
| `admin` | Platform administrator — manages global settings, roles table, views system_logs |
| `standard` | Normal user (default for new signups) |

Checked via `is_admin()` RLS helper.

### Org-level roles (`user_roles` table + `roles` table)

| Slug | Purpose |
|------|---------|
| `owner` | Organization owner — full org management |
| `admin` | Organization administrator — member management, org settings |
| `member` | Standard organization member |

Checked via `is_org_admin(p_org_id)` RLS helper (returns true for `owner` or `admin` slugs).

## Permission Matrix

| Resource | Read | Write | Admin |
|----------|------|-------|-------|
| Own profile | Any authenticated | Any authenticated | — |
| Same-org profiles | Any org member | — | — |
| Organization details | Any org member | Org admin/owner | — |
| Roles (global definitions) | Any authenticated | App admin | — |
| User role assignments | Any org member | Org admin/owner | — |
| App settings (global) | Any authenticated | App admin | — |
| System logs | App admin | Via `log_event()` RPC | — |

## Key Design Decisions

- A user can be a `standard` app user but still be an `owner`/`admin` within their organization
- `profiles.role` is protected by `protect_profile_fields()` trigger — cannot be changed via direct PostgREST UPDATE
- Role assignments use soft delete (`deleted_at`) — `assign_role()` reactivates soft-deleted assignments

## Related Standards

- See `agent-os/standards/supabase/rls-pragmatic.md`
- See `docs/database/supabase-foundation.md` for full RLS policy details
