---
TITLE: Error Logging (hub)
AI_CONTEXT: Load FIRST when orienting to any error tracking, observability, or system_logs work. Index of every error-logging surface with implementation status and link to the deep doc.
DEPENDENCIES:
  - ../../infrastructure/posthog/README.md
  - ../../infrastructure/sentry/README.md
TECH:
  - sentry
  - supabase
STATUS: partial
---

# Error Logging

Hub doc for the error-logging and observability surface of this template. Every subsystem below has its own deep doc; this file is the entry index.

## User stories

- As a **developer debugging a production error**, I want to call `logError()` in any try/catch and get a full stack trace with user context in PostHog, so I can reproduce the issue without adding one-off console logs.
- As a **developer adding error tracking to a new feature**, I want a single `logError()` utility that works identically in Edge Functions and server components, so I do not wire up PostHog directly and risk inconsistent context.
- As an **oncall engineer**, I want an alert to fire when a new error type first appears in production, so I can react before users report it.
- As a **fork maintainer**, I want Sentry to remain dormant unless I set a `SENTRY_DSN` env var, so the template runs out of the box without requiring a Sentry account.
- As an **admin**, I want to see error trends (count by type, over time) in the admin dashboard, so I can judge system health without opening PostHog directly.

## Journey map: caught exception (happy path)

```
+-------------+    +-------------+    +-------------------+    +-------------------+
| try/catch   | -> | logError()  | -> | reportError()     | -> | PostHog event     |
| (any layer) |    | lib/logging |    | lib/observability |    | (client + server) |
+-------------+    +-------------+    +-------------------+    +-------------------+
                                                |
                          +---------------------+---------------------+
                          |                                           |
                          v                                           v
              +-----------------------+                  +----------------------+
              | INSERT system_logs    |                  | Sentry (if DSN set)  |
              | (supabase, server-    |                  | breadcrumbs + issue  |
              |  side, always-on)     |                  | grouping             |
              +-----------------------+                  +----------------------+
                          |
                          v
              +-----------------------+
              | alert rule fires if   |
              | error count > thresh  |
              | -> notification chan. |
              +-----------------------+
                          |
                          v
              +-----------------------+
              | admin dashboard       |
              | error trends table    |
              +-----------------------+
```

Failure branches: DB insert to `system_logs` fails -> PostHog still receives the event (dual-path, each independent). PostHog unreachable -> `system_logs` catches it. Alert channel down -> error is persisted in `system_logs`; alert is retried on next threshold check.

## Status at a glance

| Subsystem | Status | Deep doc |
| --------- | ------ | -------- |
| `reportError()` via PostHog (client + server) | implemented | [`../../infrastructure/posthog/README.md`](../../infrastructure/posthog/README.md) |
| Source maps upload (`@posthog/nextjs-config`) | implemented | — |
| `system_logs` table + retention | pending | [`system-logs/log-table.md`](./system-logs/log-table.md) |
| `logError()` utility for Edge Functions | pending | [`system-logs/log-error-utility.md`](./system-logs/log-error-utility.md) |
| Structured context fields (user_id, tenant_id) | pending | [`system-logs/README.md`](./system-logs/README.md) |
| Alert rules + thresholds | pending | [`alerts/alert-rules.md`](./alerts/alert-rules.md) |
| Notification channels | pending | [`alerts/notification-channels.md`](./alerts/notification-channels.md) |
| Sentry (opt-in via `SENTRY_DSN`) | pending | [`sentry-integration/sdk-setup.md`](./sentry-integration/sdk-setup.md) |

## Key conventions

- **`logError()` is mandatory in all try/catch blocks.** Never swallow exceptions silently.
- **`reportError()` is the PostHog adapter.** `logError()` calls it; do not call `reportError()` directly from feature code.
- **`system_logs` is the always-on fallback.** PostHog is opt-in for analytics; `system_logs` is DB-level and cannot be disabled.
- **Sentry stays dormant unless `SENTRY_DSN` is set.** No conditional code branches needed; the SDK no-ops without a DSN.
- Observability layer lives in `lib/observability/` only. Never import PostHog directly from feature code.

## Tests

- Logging unit tests live in `apps/web/tests/unit/logging/` and run as part of the CI smoke suite (`pnpm test:ci`).
- P0 gate covers auth + security; logging is P1 (PR gate, `pnpm test:pr`). A broken `logError()` ships a bug but does not bypass auth.
- Known gap: no integration test verifies that `system_logs` actually receives a row when `logError()` fires. Tracked in app-snapshot.
- Tier definitions, commands, and the full gap list: [`../../qa/testing-strategy.md`](../../qa/testing-strategy.md).

## Related standards

- `.claude/skills/project-standards/reference/observability-logging.md`
- `.claude/skills/project-standards/reference/observability-logging.md`
