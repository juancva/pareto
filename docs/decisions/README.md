---
ID: ADR-README
TITLE: Architecture Decision Records — Conventions
AI_CONTEXT: Load when creating a new ADR or reviewing past decisions. Contains the template and rules for the docs/decisions/ folder.
DEPENDENCIES: []
TECH: [domain]
---

# Architecture Decision Records

Lightweight records of significant architectural decisions. Format: [MADR 4.0 minimal](https://adr.github.io/madr/).

## When to write an ADR

- Choosing between two or more viable technical approaches
- Adopting or dropping a technology, library, or pattern
- Making an architectural choice that constrains future work
- Overriding or deviating from an existing standard

**Do NOT write an ADR for:** routine coding decisions, bug fixes, style choices already covered by agent-os standards, or anything that can change freely without cascading consequences.

## Template

File: `docs/decisions/NNNN-kebab-title.md` (4-digit zero-padded number, auto-assigned)

```markdown
---
ID: ADR-NNNN
TITLE: Decision Title
AI_CONTEXT: Load when [trigger — e.g., "making auth decisions" or "choosing logging approach"]
DEPENDENCIES: []
ticket: [optional URL — Linear LIN-123, ClickUp, GitHub #123]
---

# NNNN. Decision Title

**Date:** YYYY-MM-DD
**Status:** accepted

## Context and Problem Statement

[2-4 sentences describing what problem or situation led to this decision]

## Considered Options

- **[Option A — chosen]** — brief description
- **[Option B — rejected]** — brief description

## Decision Outcome

**Chosen:** [Option A] — [1-2 sentence explanation of why]

### Consequences

- [What becomes easier or better]
- [What is constrained or harder]
```

## Rules

- **Immutable:** Never edit a past ADR. If a decision changes, create a new ADR with `Status: superseded by NNNN` on the old one.
- **Numbering:** Sequential 4-digit, zero-padded (`0001`, `0012`, `0123`). Assigned by `/record-decision` skill.
- **Status values:** `accepted` | `superseded by NNNN` | `deprecated`
- **Language:** English only
- **No AI slop:** Every line actionable. Skip sections if they add no value.
- **Ticket field:** Optional. Works with any PM tool URL (Linear, ClickUp, GitHub Issues).

## Quick creation

Run `/record-decision` to create an ADR conversationally — the skill handles numbering, template, and `docs/index.yml` registration.

## Related

- `/record-decision` — skill for creating ADRs quickly
- `/ship-feature` — closes the build loop after shipping (step 6 before ADR step 7)
- `agent-os/standards/global/documentation-structure.md` — full DAC standards

---

## ADR Category Index

Quick navigation for fork developers. Start with **Foundation** to understand the security model.

### Foundation: Auth, RLS, Logging

| ADR | Decision |
|-----|----------|
| [0001](0001-four-table-logging-system.md) | Four-table logging schema (system, audit, analytics, integration) |
| [0010](0010-audit-triggers.md) | Database-level audit triggers |
| [0011](0011-rls-strategy.md) | Row-Level Security strategy and defaults |
| [0014](0014-system-logging-service-role-only.md) | System logs restricted to service_role |
| [0015](0015-role-hierarchy-owner-only-escalation.md) | Role hierarchy: owner-only escalation |
| [0017](0017-current-setting-role-none-gotcha.md) | `current_setting('role')` returns 'none' in Supabase RLS |
| [0018](0018-get-organization-members-security-definer.md) | get_organization_members must be SECURITY DEFINER |
| [0020](0020-db-first-logging-philosophy.md) | DB-first logging: always-on vs opt-in observability |
| [0022](0022-posthog-optional-db-logging-default.md) | PostHog optional; DB logging is the fork default |
| [0032](0032-proxy-jwt-only-no-db-calls.md) | Session proxy is JWT-only, no DB calls |
| [0072](0072-revoke-anon-grants-privileged-rpcs.md) | Revoke anon grants on privileged RPCs |
| [0085](0085-consent-storage-append-only-audit-table.md) | Consent storage as append-only audit table (GDPR) |
| [0092](0092-force-rls-asymmetry-legal-pages-user-activity.md) | FORCE RLS asymmetry for legal_pages and user_activity |

### Database & Backend Layer

| ADR | Decision |
|-----|----------|
| [0003](0003-multi-tenant-in-phase-one.md) | Multi-tenant architecture from day one |
| [0028](0028-simplify-role-system-inline-org-role.md) | Simplified role system with inline org_role |
| [0029](0029-semantic-column-ordering.md) | Semantic column ordering in DB tables |
| [0049](0049-cursor-pagination-append-only-tables.md) | Cursor pagination for append-only tables |
| [0062](0062-backend-layer-selection-hierarchy.md) | Backend layer hierarchy: RPC > Edge > Route > Server Action |
| [0080](0080-two-adapters-policy-runtime-split-utilities.md) | Two-adapters policy for Node/Edge split utilities |
| [0081](0081-hooks-carve-pure-rpc-packages.md) | Hooks carve: pure-RPC in packages/hooks |
| [0088](0088-entity-hook-ssot.md) | Entity-hook SSoT pattern (one hook per entity) |
| [0093](0093-handle-error-allowlist-defense-in-depth.md) | handleError allowlist defense-in-depth |

### Frontend & UI

| ADR | Decision |
|-----|----------|
| [0026](0026-ui-first-before-business-logic.md) | UI-first: design before wiring business logic |
| [0035](0035-third-party-ui-registries.md) | shadcn/ui as default; third-party registry policy |
| [0037](0037-shadcn-create-presets-oklch.md) | shadcn presets system migration to OKLCH |
| [0042](0042-nuqs-url-state-management.md) | nuqs for URL state management |
| [0044](0044-app-shell-architecture-dashboard-01.md) | App shell architecture with dashboard-01 |
| [0045](0045-auth-forms-stay-custom.md) | Auth forms stay custom (reject Supabase UI) |
| [0047](0047-portal-url-structure.md) | Portal URL structure (`/portal/` nested routes) |
| [0053](0053-overlay-component-consistency.md) | Overlay component consistency (Sheet, Dialog, AlertDialog) |
| [0076](0076-intent-to-migrate-base-ui.md) | Intent to migrate to Base UI (gates defined) |

### Monorepo

| ADR | Decision |
|-----|----------|
| [0051](0051-monorepo-structure.md) | Monorepo structure: Turborepo + pnpm |
| [0059](0059-monorepo-structure-lock-contract.md) | Monorepo structure lock contract (11 rules) |
| [0137](0137-web-only-template.md) | Web-only template |

### Security & Patterns

| ADR | Decision |
|-----|----------|
| [0033](0033-storage-private-default-buckets.md) | Storage buckets default to private |
| [0041](0041-url-parser-redirect-validation.md) | URL-parser-based redirect validation |
| [0064](0064-file-management-architecture.md) | File management architecture (storage design) |
| [0071](0071-auth-guards-defense-in-depth.md) | Auth guards as defense-in-depth for server actions |
| [0077](0077-audit-log-placement-server-action.md) | Audit log placement: server action layer |
| [0079](0079-realtime-hooks-architecture.md) | Realtime hooks architecture (useRealtimeChannel) |
| [0090](0090-storage-shared-core-and-edge-functions.md) | Storage shared core and Edge Functions |
| [0091](0091-fork-time-index-yml-filtering.md) | Fork-time filtering of docs/index.yml |

### Superseded

| ADR | Superseded By |
|-----|---------------|
| [0013](archive/0013-two-tier-role-system.md) (archived) | [ADR-0028](0028-simplify-role-system-inline-org-role.md) |
| [0034](0034-custom-guc-trigger-bypass.md) | Migration 20260516195038 (PG17 compat) |
| [0036](archive/0036-stay-radix-defer-base-ui.md) (archived) | [ADR-0076](0076-intent-migrate-base-ui.md) |
| [0050](0050-react-native-adoption-expo.md) | [ADR-0137](0137-web-only-template.md) |
| [0052](0052-universal-code-sharing-patterns.md) | [ADR-0137](0137-web-only-template.md) |
| [0060](0060-packages-ui-stub-vs-real.md) | [ADR-0137](0137-web-only-template.md) |
| [0061](0061-web-mobile-supabase-env-split.md) | [ADR-0137](0137-web-only-template.md) |
| [0089](0089-cross-platform-feature-parity.md) | [ADR-0137](0137-web-only-template.md) |
| [0097](0097-mobile-oauth-pkce-explicit.md) | [ADR-0137](0137-web-only-template.md) |

See [archive/README.md](archive/README.md) for the archive policy.
