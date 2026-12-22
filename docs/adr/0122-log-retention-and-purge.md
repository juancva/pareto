# ADR-0122: Logs have retention windows; audit and consent are kept

Accepted, 2026-05-31.

## Context

Log tables only grow, and a trigger blocks deleting from them.

## Decision

Scheduled jobs delete old rows: `system_logs` and `integration_logs` after 90 days; `analytics_events`,
`email_logs` and `email_events` after 180. `audit_logs` and `user_consents` are never purged.

The trigger allows a delete only when the transaction sets `app.purge_context`, which only the purge functions
do. This is safe only because clients have no `DELETE` grant on those tables.

## Consequences

- Any other update or delete on those tables still fails.
- A fork with a legal limit for audit data adds its own job.
