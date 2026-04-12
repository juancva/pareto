---
ID: ADR-0014
TITLE: System logging restricted to service_role
AI_CONTEXT: Load when discussing log_event(), system_logs, error logging, or client-side error reporting architecture
DEPENDENCIES:
  - 0001-four-table-logging-system.md
  - 0005-posthog-first-sentry-phase-two.md
---

# 0014. System logging restricted to service_role

**Date:** 2026-03-15
**Status:** accepted

## Context and Problem Statement

`log_event()` RPC was originally accessible by any authenticated user, creating a DoS vector — a malicious or compromised client could flood the `system_logs` table with arbitrary entries, exhausting storage and degrading database performance. Full review identified this as Critical severity.

## Considered Options

- **Keep authenticated access with rate limiting** — add a rate limit check inside `log_event()`. Adds complexity and still allows some abuse before the limit kicks in.
- **Restrict to service_role only** — revoke authenticated access, route all client-side error reporting through the observability layer (PostHog). Simple, eliminates the vector entirely.
- **Remove log_event() entirely** — use only PostHog for all logging. Loses server-side structured logging capability.

## Decision

**Restrict `log_event()` GRANT to `service_role` only.** Client-side error reporting goes through `lib/observability/` (PostHog), not direct DB logging. Edge Functions and server-side code use the `service_role` connection to write logs.

## Consequences

- Frontend cannot call `log_event()` directly — any attempt returns a permission error.
- All client-side error reporting must go through the observability layer (`reportError()`, `trackEvent()`).
- Server-side logging (Edge Functions, webhooks, cron jobs) works via `service_role` connection — no change needed for those callers.
- Future client-side logging features (if needed) should go through an Edge Function that validates and rate-limits before writing to `system_logs`.
