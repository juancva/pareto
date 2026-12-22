# ADR-0022: Database logging is the baseline; PostHog is optional

Accepted, 2026-03-25.

## Context

The template ships PostHog wiring, which made it look required. The database tables (`system_logs`,
`audit_logs`, `analytics_events`, `integration_logs`) need no outside service. Includes the former ADR-0020.

## Decision

- Database logging through `apps/web/lib/logging/` is always on. It is owned data, queryable with SQL.
- PostHog through `apps/web/lib/observability/` adds what a database cannot: session replay, funnels, alerts.
  It starts only when its environment variables are set, and is never the only record of anything.
- Every JSON payload is sanitized before it is stored. Keys are matched by substring, so a harmless key such as
  `password_changed_at` is redacted too: a lost timestamp is cheap, a leaked secret is permanent.
- Emails are partly masked, so support can match a report to a log. `LOG_STRICT_PII=true` redacts them fully.

## Consequences

- A project without PostHog still has errors, audit, analytics and integration logs.
- The PostHog packages stay installed in every fork.
