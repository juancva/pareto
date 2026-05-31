---
TITLE: Multi-Org Readiness Blueprint (fork-time opt-in)
AI_CONTEXT: Load ONLY when a fork has decided to support multi-org-per-user and is about to plan the refactor. This is a starting map, NOT a frozen plan. Read the re-evaluation note first. Default template state is single-org (ADR-0117); do not execute this unless the fork explicitly opted in.
DEPENDENCIES:
  - ../decisions/0117-single-org-default-multi-org-opt-in.md
  - ../decisions/0028-simplify-role-system-inline-org-role.md
  - ../context/domain-rules/roles-permissions.md
  - ../context/domain-rules/multi-tenant-rules.md
TECH: [supabase, nextjs, domain]
STATUS: opt-in-not-implemented
---

# Multi-Org Readiness Blueprint

> ⚠️ **RE-EVALUATE BEFORE YOU EXECUTE (mandatory).**
> This blueprint may have been written months or years before you read it. Do NOT
> execute it as-is. When you decide to implement multi-org:
> 1. Re-plan from scratch with the **frontier model of your era**, in **high-effort
>    mode or higher** (deep reasoning, not a quick pass).
> 2. Validate every step below against the **real current state of the code** (schema,
>    RLS helpers, JWT hook support, Supabase features). Names, tables, and Supabase
>    capabilities will have drifted.
> 3. Treat this document as a **map of the territory**, not the route. Its value is
>    listing what a multi-org migration touches so nothing is forgotten, not
>    prescribing exact SQL.
> Why: this is a high-blast-radius schema + auth refactor. It deserves the best
> reasoning available at execution time, against live facts, not a stale copy.

## Status and scope

Default template state: **single-org-per-user** (`org_role` on `profiles`, one org
created per user on signup). This is correct for the large share of B2B SaaS where a
user belongs to exactly one organization. See ADR-0117 for why this is the default and
why the role *values* (`owner/admin/member`, `admin/standard`) are NOT changed.

Implement this blueprint ONLY if your product needs one user to belong to **multiple
organizations with a different role in each** (collaboration tools, marketplaces,
agencies, anything with an org switcher). If unsure, stay single-org: adding multi-org
later is a contained refactor mapped here; ripping it out if unused is wasted work.

## The core shift

| Dimension | Single-org (current) | Multi-org (this blueprint) |
|---|---|---|
| Membership home | `profiles.org_role` + `profiles.organization_id` | `organization_members(organization_id, user_id, org_role)` junction |
| "My org" | The one org on my profile | The **active** org for this session |
| Active org source | implicit (only one) | explicit: a claim in the JWT (Custom Access Token Hook) or an `active_organization_id` resolver |
| Role lookup | `profiles.org_role` | `org_role` for `(active_org, user)` in the junction |

## Refactor map (re-plan, do not copy)

Order follows the repo's web-first parity flow (migration -> typegen -> RLS/RPC ->
hooks -> web UI -> mobile UI). Each item is a thing to PLAN, not finished SQL.

### 1. Schema (migration)
- Create `organization_members (organization_id uuid FK, user_id uuid FK, org_role text CHECK (owner|admin|member), created_at, created_by, updated_at, updated_by, PRIMARY KEY (organization_id, user_id))`.
- Backfill: one row per existing `profiles` (`organization_id`, `id`, `org_role`).
- Decide the fate of `profiles.org_role`: drop it (single source of truth = junction) vs keep as a denormalized cache (drift risk; usually drop).
- Decide the fate of `profiles.organization_id`: repurpose as `active_organization_id` (last/selected org) OR drop and resolve active org from the JWT claim only.
- Add a "last owner per org" guard at the junction level (the current guard lives in `update_member_role`; it must now scope by org).

### 2. Active-org mechanism (the hard part)
- Pick how the active org is carried: **Supabase Custom Access Token Hook** injecting `organization_id` + `org_role` claims is the canonical path (see Supabase RBAC docs). Alternative: server-resolved `active_organization_id` column read per request.
- An org switcher must update the active org (re-issue JWT / update the column) and bust caches.
- Every place that calls `get_my_organization_id()` now means "active org", not "my only org".

### 3. RLS + helpers
- Rewrite `get_my_organization_id()` to read the active-org claim (or resolver), not `profiles.organization_id`.
- Rewrite `is_org_admin(org_id)` to read `organization_members` for `(org_id, auth.uid())`.
- Re-verify all 7 tenant-scoped tables' policies still isolate correctly under the new "active org" semantics. INSERT/UPDATE parity still mandatory.
- Add RLS to `organization_members` itself (a user sees their own memberships; org admins/owners manage members of their org).

### 4. RPCs
- `auto_create_profile` trigger: create org + insert into `organization_members` (owner), instead of writing `profiles.org_role`.
- `update_member_role(p_user_id, p_new_role, p_org_id)`: write the junction; keep owner-only escalation + self-revocation + last-owner guards, now scoped per org.
- `get_organization_members`, `get_my_profile`, and any RPC reading `org_role` from `profiles`: read the junction / active claim instead.
- New RPCs: list-my-organizations, switch-active-org, invite-member, accept-invite (invitations become real, not placeholder).

### 5. Types + hooks
- Regenerate `packages/types/database.types.ts`.
- Update entity hooks that assume a single org (the org/profile hooks in `packages/hooks/src/`). Add a hook for "my organizations" + active-org state.

### 6. UI (web first, then mobile)
- Build the org switcher (the `docs/features/multi-tenant/switching/` placeholders become real).
- Invitation flow UI.
- Reconcile onboarding: today the wizard keys off `app_role`; revisit for multi-org join flows.

### 7. Docs to reconcile when done
- Flip `docs/features/multi-tenant/switching/*` from `not-implemented`.
- Update `docs/context/domain-rules/multi-tenant-rules.md` and `roles-permissions.md`.
- Update the `organizations` table comment (fixed for single-org in migration `20260531201459`) to describe junction-based membership.
- Record a new ADR for the executed design (this blueprint is the pre-map; the ADR captures what you actually built).

## Open decisions the fork must make (before planning)
- One active org at a time, or simultaneous multi-org views? (Most SaaS: one active.)
- Billing per org or per user? (Affects who owns the subscription.)
- Can a user create multiple orgs, or only be invited? (Affects signup + invites.)
- Personal/solo org auto-created on signup, or no org until invited/created?

## How to execute
Hand this file to `/shape-spec` (or your era's planning skill) with the re-evaluation
note honored: it produces a phased plan with smoke checkpoints and review tiers. The
schema + RLS + auth phases are risk-keyword (auth, rls, migration) and force review
tier >= medium; treat the active-org/JWT phase as the highest-risk slice.
