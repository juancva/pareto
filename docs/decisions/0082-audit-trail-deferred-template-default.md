---
ID: ADR-0082
TITLE: Audit Trail Coverage Deferred as Template Default
AI_CONTEXT: Load when designing a new mutation RPC, deciding whether to add audit log calls, evaluating fork-time compliance needs (SOC2/HIPAA), or revisiting the audit_logs coverage gap.
DEPENDENCIES:
  - ./0001-four-table-logging-system.md
  - ./0010-audit-triggers.md
  - ./0014-system-logging-service-role-only.md
  - ./0077-audit-log-placement-server-action-not-rpc.md
TECH: [supabase, domain]
---

# 0082. Audit Trail Coverage Deferred as Template Default

**Date:** 2026-05-07
**Status:** accepted

## Context and Problem Statement

Pareto ships with two helpers (`public.log_audit_event(...)` and `public.log_event(...)`) plus the `audit_logs` and `system_logs` tables (FORCE RLS, admin-only SELECT, REVOKE FROM PUBLIC, service_role-only EXECUTE on the writers). ADR-0077 (2026-05-01) established the pattern: audit lives in the TypeScript server action layer post-`rpc()`, never inside SECURITY DEFINER RPCs.

A 2026-05-07 sweep against `dev` found partial coverage:

| RPC | Caller path | Audit today |
|---|---|---|
| auth flows (signup, signin, password reset) | TS server action (`apps/web/lib/auth/server-actions.ts`) | yes (`logAudit({ ..., entityType: "auth" })`) |
| `upsert_legal_page` | TS server action (`apps/web/lib/actions/admin/upsert-legal-page.ts`) | yes |
| `update_brand_settings` | TS server action (`apps/web/lib/actions/brand-settings.ts`) | yes |
| storage `create_user_file` / `confirm_user_file` / `soft_delete_user_file` | TS server action (`apps/web/lib/storage/file-actions.ts`) | yes |
| `update_my_profile` | client React Query hook (`packages/hooks/src/use-profile.ts`) | no |
| `update_my_organization_name` | client React Query hook (`packages/hooks/src/use-profile.ts`) | no |
| `update_user_app_role` | client React Query hook (`packages/hooks/src/use-admin-users.ts`) | no |
| `deactivate_user` | client React Query hook (`packages/hooks/src/use-admin-users.ts`) | no |
| `update_member_role`, `deactivate_my_account` | not invoked from web today | no |

The gap is concrete: every RPC that lives behind a TypeScript server action has audit; every RPC invoked directly from a browser-side React Query hook (using `supabase.rpc(...)` against the user's session) bypasses the audit layer because there is no server action in the path.

## Considered Options

- **Option A: Database-level trigger that writes `audit_logs` from a generic AFTER trigger on every mutating RPC's target table.** Pros: zero per-RPC code, 100% coverage by construction, robust. Cons: a trigger failure becomes a mutation failure (write path coupling), no request-scope context (IP, user agent, intent), every fork inherits an `audit_logs` table that fills regardless of whether the fork wants forensic data, and forks must configure retention/cleanup from day one even when they have no use for the data.

- **Option B: Add a new standard (`supabase/audit-logging-on-mutations.md`) plus sample `logAudit()` calls in 4-5 critical RPCs (`update_my_profile`, `update_user_app_role`, `deactivate_my_account`, `update_brand_settings`, `update_member_role`).** Pros: opt-in, contextual, aligned with ADR-0077, flexible per-case metadata. Cons: requires per-RPC discipline forever; the plan that surfaced this gap (`audita-que-podriamos-hacer-whimsical-tarjan.md`) acknowledges that without a write-time enforcement rule, drift to "some RPCs audited, some not" is guaranteed within 6 months. Adding sample code without a trigger rule that enforces parity for every new RPC just moves the inconsistency from "no audit anywhere on hooks" to "audit on the four we touched, none on the next ten."

- **Option C: Defer the gap, document it as an explicit deferral, keep the helpers and tables as ready-to-use seed.** Pros: applies change-burden-of-proof; honest with forkers about what the template guarantees and what they own; preserves the helpers as zero-cost infrastructure for forks that need it; matches the existing pattern (auth, admin, brand, storage all already audited via server actions). Cons: helpers exist in the schema without being invoked from every mutation; forks that need full audit coverage must add it themselves following ADR-0077.

## Decision Outcome

**Chosen: Option C.** Deferral with this ADR as the explicit record. No code changes. The four already-audited paths stay as-is. The four client-hook RPCs without audit (`update_my_profile`, `update_my_organization_name`, `update_user_app_role`, `deactivate_user`) are documented as a known template gap in `docs/product/app-snapshot.md` so forkers see it before they ship.

Three concrete reasons this is the right call now and not later:

1. **Change-burden-of-proof.** No fork pending with SOC2/HIPAA/fintech-audit needs, no forensic incident on the books where missing audit data caused a real problem, no user-facing feature waiting on "show me my profile change history." Per `agent-os/standards/global/change-burden-of-proof.md`, a change without signal is churn. Adding a global trigger or sample RPCs without a real driving case adds infrastructure cost (retention, partitioning, index bloat, mutation-fail-on-trigger-fail risk) that every fork pays even when it does not need the feature.

2. **The pattern is already established.** ADR-0077 fixed the architectural question (audit lives in server action layer, not in RPCs). The four mutations that go through server actions today follow that pattern. The remaining gap is not "we don't know how to audit"; it is "four mutations were exposed via React Query hooks instead of server actions." Forks that need full audit will either (a) wrap those hooks in server actions and add `logAudit()`, or (b) move the audit call into the hook itself. Both are mechanical follow-ups to ADR-0077, not new architecture.

3. **Sample-without-enforcement creates worse drift than no-sample.** Option B's own analysis admits this: with no write-time rule that flags every new mutation RPC missing an audit call, four sample RPCs become four-of-twenty within six months, and reviewers cannot tell if a missing `logAudit()` is intentional (low-risk mutation) or forgotten (compliance break). The honest state is "we explicitly do not enforce audit on every mutation"; encoding that as deferral is more truthful than encoding it as four green examples.

### Consequences

- The helpers `public.log_audit_event(...)` and `public.log_event(...)` stay in the baseline migration as ready-to-use infrastructure. They are not dead code; they are the seed any fork uses to add audit per their compliance scope.
- The `audit_logs` and `system_logs` tables stay as-is (FORCE RLS, admin-only SELECT, REVOKE FROM PUBLIC + anon + authenticated, service_role-only EXECUTE on writers). No schema change.
- ADR-0077 remains the canonical placement rule when audit IS added (TS server action layer, not inside RPCs).
- `docs/product/app-snapshot.md` adds an entry under the App Health section noting the four client-hook RPCs without audit so forkers see it before launch. Severity: nice-to-have for the template, should-fix for any fork with compliance scope.
- Forks that need full audit (SOC2 readiness, HIPAA, fintech with append-only legal record) follow a documented two-step path: (a) wrap the four bypassing RPCs in TS server actions per ADR-0077, (b) call `logAudit()` post-`rpc()` in those server actions. No new standard or trigger needed.
- This ADR is the trigger to revisit if any of the following surfaces: a fork with explicit SOC2/HIPAA/fintech scope, a forensic incident in any deployment of Pareto where missing audit data caused a real recovery problem, or a feature request for a user-facing change-history view on profile, role, or organization settings.
- We do NOT add a `supabase/audit-logging-on-mutations.md` standard. Adding a standard without a write-time rule that enforces parity creates worse drift than the current honest gap.
- We do NOT add a database-level trigger for auto-capture. The mutation-fail-on-trigger-fail coupling is too high a price for a feature no current consumer needs.

## Revisit triggers

This ADR should be reopened (not retroactively edited; superseded by a new ADR) when any of these signals appears:

1. A fork of Pareto starts a SOC2 Type II, HIPAA, or PCI-DSS audit and the auditor flags the missing trail.
2. Any deployment hits an incident where "we cannot tell who changed this profile/role/setting" blocks recovery or legal response.
3. A user-facing feature ("activity feed", "change history on settings", "admin audit timeline beyond admin actions") is shipped or planned, requiring per-mutation event capture.
4. The number of mutations behind client hooks (currently 4) grows past 10 without a review of audit posture.

Until one of those triggers fires, the template ships with partial audit (server-action paths only) and that is the documented contract.
