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

## Why this shape (industry evidence)

These role values and column choices were validated against how leading B2B SaaS and auth platforms model roles (GitHub, Slack, Linear, Notion, Vercel, Stripe, WorkOS, Clerk, plus Supabase RBAC guidance). They are deliberate, not incidental. Do not re-litigate without new evidence (ADR-0118).

### Why enums, not booleans

`app_role` and `org_role` are single columns with a closed value set (CHECK constraint), not several booleans (`is_admin`, `is_owner`). The roles are mutually exclusive and hierarchical, so an enum makes illegal states unrepresentable: a boolean pair would allow `is_owner = true, is_admin = false` (a meaningless "owner with no admin rights"); an enum cannot. This is the "make illegal states unrepresentable" principle (Minsky).

- **No `is_app_owner` boolean.** Redundant: `admin` is already the top app role. `is_app_owner = true` with `app_role = standard` is a contradiction.
- **No `is_org_owner` boolean.** Same reason: `owner` is the top org role.

### Why "owner" is an org role, not a flag

GitHub, Slack, Vercel, Stripe, Linear, and Notion all model org "owner" as the highest value of a hierarchical role, not a separate flag. A standalone `is_owner` flag earns its place only when ownership (billing, account transfer) must be orthogonal to the permission level (e.g. Slack's enterprise `primary_owner`). That is a specific feature, not a template default; the last-owner guard in `update_member_role()` already covers the essential case.

### Why "member", not "standard", for the base org role

`member` is the universal term for the base org membership level (GitHub, Slack, Linear, Notion, Vercel, WorkOS, Clerk all use it). `member` communicates *belonging to an organization*; `standard` (the app level) communicates *type of platform account*. They are different axes on purpose. Renaming `member` to `standard` would diverge from every surveyed product and blur the two axes (note `admin` already appears in both, disambiguated by context).

### When a boolean WOULD be right

A boolean is correct only for a dimension genuinely independent of the role enum, e.g. `is_suspended` (any role can be suspended) or a future `is_billing_contact`. Ownership and permission level are not independent here, so they stay in the enum.

## Related Standards

- See `.claude/skills/project-standards/reference/supabase-rpc-rls.md`
- See `docs/database/supabase-foundation.md` for full RLS policy details
- See `docs/decisions/0118-single-org-default-multi-org-opt-in.md` for the membership-model decision and the multi-org fork-time opt-in
