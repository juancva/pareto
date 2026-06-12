---
TITLE: Event Logging (hub)
AI_CONTEXT: Load FIRST when orienting to any audit trail or analytics event work in this template. Index of every logging sub-domain with implementation status and links to deep docs.
DEPENDENCIES:
  - ../../architecture/technical-inventory/triggers.md
  - ../../qa/testing-strategy.md
TECH:
  - supabase
  - nextjs
STATUS: not-implemented (scaffolded)
---

# Event Logging

Hub doc for the event-logging surface of this template. Three sub-domains (audit trail, analytics events, system events) each have their own deep doc; this file is the entry index.

## User stories

- As a **product manager**, I want business events (user signed up, subscription started, feature used) tracked in PostHog, so I can analyze funnel conversion without writing SQL.
- As a **security or compliance reviewer**, I want an append-only audit trail that records who did what and when (actor, action, table, before/after state), so I can reconstruct any mutation for incident response or regulatory audit.
- As a **developer adding a mutation**, I want a single `logAudit()` call that handles insert into `audit_logs` automatically, so I don't need to wire event tracking into every RPC or server action by hand.
- As an **admin**, I want to filter the `/admin/audit-logs` table by user, action type, or date range, so I can investigate a specific account's activity quickly.
- As a **fork maintainer**, I want to choose between PostHog-only analytics and DB-backed audit logging independently, so I can enable only the tier my compliance posture requires.

## Journey map: audit trail happy path

```
+------------------+    +---------------------+    +---------------+
|  User action     | -> |  Server action /    | -> |  logAudit()   |
|  (UI mutation)   |    |  RPC mutation       |    |  call         |
+------------------+    +---------------------+    +---------------+
                                                           |
                                                           v
                                                  +------------------+
                                                  |  INSERT into     |
                                                  |  audit_logs      |
                                                  |  (append-only)   |
                                                  +------------------+
                                                           |
                                                           v
                                                  +------------------+
                                                  |  RLS gates read  |
                                                  |  (admin-only     |
                                                  |   SELECT policy) |
                                                  +------------------+
                                                           |
                                                           v
                                                  +------------------+
                                                  |  /admin/         |
                                                  |  audit-logs      |
                                                  |  (UI table)      |
                                                  +------------------+
```

Failure branches: mutation fails before `logAudit()` call -> no orphan log entry; RLS blocks non-admin read -> 403, audit row still exists; `logAudit()` itself throws -> log error to `system_logs`, mutation still commits (logging is non-critical path).

## Status at a glance

| Sub-domain | Status | Deep doc |
| ---------- | ------ | -------- |
| Audit trail (`audit_logs` table, `logAudit()`) | not-implemented | [`audit-trail/`](./audit-trail/) |
| Analytics events (PostHog via `lib/observability/`) | not-implemented | [`analytics-events/`](./analytics-events/) |
| System events (errors, integrations, background jobs) | not-implemented | [`events/`](./events/) |

## Tests

- Logging functions (`logAudit`, `logError`, `logAnalytics`) have unit coverage under `apps/web/tests/unit/logging/` once implemented; this directory runs in the CI smoke gate (`pnpm test:ci`).
- RLS policies on `audit_logs` belong in the P0 security suite (`apps/web/tests/unit/security/`); a misconfigured read policy is a privilege escalation.
- Integration tests that verify a mutation produces an `audit_logs` row are P1 scope.
- Tier definitions, commands, and coverage matrix: [`../../qa/testing-strategy.md`](../../qa/testing-strategy.md).

## Related standards and decisions

- `.claude/skills/project-standards/reference/database.md`: schema conventions and logging function signatures.
- `.claude/skills/project-standards/reference/observability-logging.md`: when to use `logError` vs `logAudit` vs `logAnalytics` vs `logIntegration`.
- `lib/logging/` (DB-first, always-on) vs `lib/observability/` (PostHog, opt-in): both are scaffolded in this template per ADR-0022.
- `docs/features/audit-logs/`: the admin UI surface that consumes `audit_logs` (separate from this logging mechanism doc).
