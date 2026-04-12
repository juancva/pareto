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

### App-level roles (`profiles.app_role` column)

| Role | Purpose |
|------|---------|
| `admin` | Platform administrator — manages global settings, views system_logs |
| `standard` | Normal user (default for new signups) |

Checked via `is_admin()` RLS helper.

### Org-level roles (`profiles.org_role` column)

| Value | Purpose |
|-------|---------|
| `owner` | Organization owner — full org management |
| `admin` | Organization administrator — member management, org settings |
| `member` | Standard organization member |

Checked via `is_org_admin(p_org_id)` RLS helper (returns true for `owner` or `admin` values).

## Permission Matrix

| Resource | Read | Write | Admin |
|----------|------|-------|-------|
| Own profile | Any authenticated | Any authenticated | — |
| Same-org profiles | Any org member | — | — |
| Organization details | Any org member | Org admin/owner | — |
| App settings (global) | Any authenticated | App admin | — |
| System logs | App admin | Via `log_event()` RPC | — |

## Key Design Decisions

- Onboarding wizard (`OnboardingFlow`) is shown only to users with `app_role = 'admin'`. Standard members skip it entirely and are routed directly to the portal on first login.
- A user can be a `standard` app user but still be an `owner`/`admin` within their organization
- `profiles.app_role` and `profiles.org_role` are both protected by `protect_profile_fields()` trigger — cannot be changed via direct PostgREST UPDATE
- Org-level roles are stored directly on `profiles.org_role` (no junction table). Role changes go through `update_member_role()` RPC (org-admin-only).

## Related Standards

- See `agent-os/standards/supabase/rls-pragmatic.md`
- See `docs/database/supabase-foundation.md` for full RLS policy details
