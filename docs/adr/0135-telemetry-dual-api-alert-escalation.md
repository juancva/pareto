# ADR-0135: No unified telemetry module; `logError` can alert

Accepted, 2026-06-11.

## Context

A review proposed one module over the database logs and PostHog. The only real problem was code that built the same
payload twice to send it to both.

## Decision

- Server code calls `logError`. With `{ alert: true }` it also notifies PostHog.
- Browser code calls `reportError`. It cannot write to `system_logs`, so the two functions stay separate.
- One `scrub()` cleans both, with a policy per destination: the database keeps UUIDs, PostHog does not.

## Consequences

- Consider one module again only if a third destination appears.
