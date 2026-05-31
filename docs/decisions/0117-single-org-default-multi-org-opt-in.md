---
ID: ADR-0117
TITLE: Single-org-per-user default, multi-org as a fork-time opt-in
AI_CONTEXT: Load when discussing the membership model (one user to one org vs many), multi-org support, org switching, or whether to refactor org_role into a junction table. Complements ADR-0028 (which inlined org_role on profiles).
DEPENDENCIES:
  - 0028-simplify-role-system-inline-org-role.md
  - 0003-multi-tenant-in-phase-one.md
  - 0012-rename-tenants-to-organizations.md
---

# 0117. Single-org-per-user default, multi-org as a fork-time opt-in

**Status:** accepted
**Date:** 2026-05-31
**Complements:** ADR-0028 (does not supersede it)

## Context

ADR-0028 collapsed the role system into two columns on `profiles`
(`app_role`, `org_role`) and, as an explicit YAGNI tradeoff, tied each user to
exactly one organization (`org_role` lives on `profiles`, populated by the
`auto_create_profile` trigger on signup). It deferred multi-org-per-user until a
real feature required it.

While auditing the role model for fork-readiness we ran an industry survey
(GitHub, Slack, Linear, Notion, Vercel, Stripe, WorkOS, Clerk, plus Supabase's
official RBAC guidance). Two findings:

1. **The role values and naming are already correct.** `owner > admin > member`
   for org-level and `admin | standard` for app-level match the dominant B2B
   pattern. `member` is the universal term for the base membership level (every
   surveyed product uses it). Modeling `owner` as a hierarchical enum value
   (not a separate `is_owner` boolean) is the dominant pattern and avoids
   illegal states (a boolean would allow `is_owner=true, role=member`). A
   separate `is_app_owner` boolean is redundant for the same reason. See
   `docs/context/domain-rules/roles-permissions.md` for the full rationale and
   evidence.

2. **The membership model is the real ceiling, not the role values.** Serious
   B2B SaaS (collaboration tools, marketplaces, agencies) let one user belong to
   many orgs with a different role in each, backed by a membership table
   `organization_members(organization_id, user_id, org_role)`. The current
   single-org model cannot express that. Two stale artifacts confirmed the
   design once contemplated multi-org but the schema stayed single-org: a
   phantom `organization_members` reference in the `organizations` table comment
   (fixed in migration `20260531201459`), and `not-implemented` placeholder docs
   for "Tenant Switching" / "Tenant Picker" (switching only makes sense across
   multiple orgs).

The template targets senior forkers. Forcing multi-org on every fork would
violate KISS for the (large) share of products where one user belongs to one
org. But leaving the multi-org path undocumented forces the forker who needs it
into schema archaeology.

## Decision

1. **Single-org-per-user is the template default.** No schema change.
   `org_role` stays on `profiles`; the role values and naming are confirmed
   correct and are NOT changed.

2. **Multi-org-per-user is an explicit fork-time opt-in.** It is surfaced as a
   "Product architecture decisions" question in `docs/fork-guide.md` (decide
   before building), and backed by an executable blueprint at
   `docs/specs/multi-org-readiness.md` that a forker can hand to `/shape-spec`.

3. **The blueprint must be re-planned, not copied, at execution time.** Because
   a fork may implement multi-org months or years later, the blueprint opens
   with a mandatory note: re-evaluate and re-plan from scratch with the frontier
   model of that era, in high-effort mode or higher, validating against the real
   state of the code then. The blueprint is a starting map, not a frozen plan.

## Consequences

**Positive:**
- Forkers get a conscious decision point at the cheapest moment (fork time).
- The majority single-org case carries zero extra complexity.
- The minority multi-org case starts from a real plan, not from zero.
- The two stale artifacts (phantom comment, placeholder docs) are reconciled.

**Negative:**
- The blueprint can drift out of date. Mitigated by the mandatory re-plan note
  (point 3): the forker re-derives the plan with current tooling, never executes
  a stale one blindly.
- Adding multi-org later is a non-trivial refactor (membership table, RLS on
  every tenant-scoped table, an active-org claim in the JWT, an org switcher).
  This is the same cost ADR-0028 accepted; this ADR makes the cost visible and
  pre-mapped instead of hidden.

**Relationship to ADR-0028:** this ADR does not reverse ADR-0028. The inline
two-column role design stands. This ADR records the evolution policy (how and
when single-org becomes multi-org) that ADR-0028 left implicit.
