---
ID: ADR-0122
TITLE: Log Retention Windows and Automated Purge
AI_CONTEXT: Load when working on log tables (system_logs, analytics_events, integration_logs, email_logs, email_events), the enforce_append_only trigger, pg_cron jobs, or any retention/purge logic. Records the retention window per log table and the append-only-bypass mechanism the purge uses.
DEPENDENCIES:
  - docs/decisions/0020-logging-strategy.md
  - docs/decisions/0022-posthog-optional-db-logging-default.md
TECH: [supabase, postgres]
---

# 0122. Log Retention Windows and Automated Purge

**Date:** 2026-05-31
**Status:** accepted
**Extends:** ADR-0020 (logging strategy) and ADR-0022 (PostHog optional, DB logging default). Does not supersede either.

## Context and Problem Statement

A full-review-loop audit (2026-05-31) of the logging subsystem found that every append-only log
table grows without bound. `pg_cron` is installed (squashed baseline) but never scheduled, and the
`system_logs` table carries a comment promising "purge rows older than 90 days via a scheduled job"
that does not exist. `system_logs` (every `logError`), `analytics_events`, and `integration_logs`
(every external API call) are the highest-volume tables; with no retention they dominate DB size and
index bloat within months of a fork going live, degrading both inserts and admin reads.

The append-only design compounds the problem: the `enforce_append_only` trigger raises on UPDATE and
DELETE for these tables, so an operator cannot purge old rows without a privileged, deliberate path.

## Considered Options

- **Active purge with sensible defaults, shipped in the template (chosen):** pg_cron jobs delete rows
  past a per-table retention window. Forks inherit protection by default; changing a window is a
  one-line edit in a migration.
- **Purge functions present but cron disabled (opt-in per fork):** maximum flexibility, but repeats
  the exact failure that motivated this ADR (a distracted fork lets the tables grow unbounded). The
  default state should be safe, not unbounded.
- **Native range partitioning + DROP PARTITION:** cheaper retention at very high volume (no mass
  DELETE), but heavier schema and operational surface than a forkable template needs today. Deferred:
  revisit for `audit_logs` if a fork reaches sustained high write volume.

## Decision Outcome

**Chosen:** ship active pg_cron purge with the windows below. Forks edit one migration to change them.

| Table | Retention | Rationale |
|-------|-----------|-----------|
| `system_logs` | 90 days | Operational debug logs; oldest value is short-lived |
| `integration_logs` | 90 days | External-call telemetry; short-lived |
| `analytics_events` | 180 days | Product analytics; longer trend window than ops logs |
| `email_logs` | 180 days | Delivery history; aligns with email_events |
| `email_events` | 180 days | Webhook delivery lifecycle; aligns with email_logs |
| `audit_logs` | KEEP indefinitely | Compliance / forensic trail; never auto-purged. Revisit with partitioning if volume demands. |
| `user_consents` | KEEP indefinitely | GDPR Art. 7 consent record; legal retention |
| `notifications` | (not a log) | Out of scope; lifecycle owned by the notifications feature |

### Append-only-bypass mechanism

The `enforce_append_only` trigger raises on DELETE. The purge functions must delete. Of the three
options (DISABLE TRIGGER which takes an exclusive lock; a separate owner-only path; a session-GUC
gate), the chosen mechanism is the **txn-local GUC**:

- `enforce_append_only` is extended to skip the RAISE only when `current_setting('app.purge_context', true) = 'true'`.
- Each purge function is `SECURITY DEFINER` (owner `postgres`), `service_role`-only by grant, and sets
  the GUC via `set_config('app.purge_context', 'true', true)` (txn-local) immediately before its DELETE.
- This is privilege-safe ONLY in combination with the table-level grant revoke (same audit): after
  `INSERT/UPDATE/DELETE/TRUNCATE` are revoked from `anon`/`authenticated`, no unprivileged caller can
  both set the GUC and hold DELETE on the table. The GUC is set exclusively inside the purge functions.

### Consequences

- A fresh fork is protected from unbounded log growth on day one.
- The append-only guarantee is preserved for every non-purge path: a normal `DELETE`/`UPDATE` on any
  of the 7 append-only tables still raises `42501`. This is verified by an automated test.
- The pg_cron scheduler may not run in local Supabase; the purge FUNCTIONS are testable directly in
  local (call + assert), the scheduled firing is verified in dev.
- A fork that wants different windows edits the `cron.schedule` calls in one migration; a fork that
  wants no purge runs `cron.unschedule(...)`.
- `audit_logs` and `user_consents` are deliberately never auto-purged (compliance); a fork with a
  legal retention limit adds its own scheduled purge for those.

## Implementing artifacts

- Migration `<ts>_log_retention_purge.sql`: extends `enforce_append_only`, adds purge functions + cron.
- Standard `agent-os/standards/database/event-logging.md` (retention section) documents the HOW.

## Revisit triggers

1. A fork reports `audit_logs` growth becoming a problem: introduce monthly range partitioning +
   DROP PARTITION instead of a row-delete purge.
2. A retention window proves wrong for a common fork type (e.g. fintech needs 7-year audit): make the
   windows configurable via a settings table rather than hard-coded in the migration.
3. pg_cron is unavailable in a target environment: fall back to an external scheduler (GitHub Action,
   Vercel cron) calling the purge functions over RPC.
