# ADR-0135: Telemetry keeps the dual API; alert escalation via logError option

**Status:** Accepted (design approved 2026-06-11; implementation pending)
**Date:** 2026-06-11
**Cross-ref:** ADR-0020 (DB-first logging), ADR-0022 (PostHog observability opt-in), `agent-os/standards/global/logging-observability.md`

## Context

The 2026-06-09 architecture review proposed a new telemetry module with a single small interface behind which DB (`system_logs`) and PostHog sinks live as adapters, replacing `logError`/`reportError` as the canonical entry points. Verified friction: 3 server files (`app/(auth)/callback/route.ts`, `app/api/auth/post-signup-email/route.ts`, `lib/email/index.ts`) hand-build the SAME payload twice to escalate an alertable error to both sinks; the "when to page PostHog too" contract lives in heads and comments (e.g. the SEC-1 note), not code. Non-friction: 55 `logError` call sites and all client `reportError` call sites follow the existing contract without issue (client code physically cannot reach `system_logs`; the split import is information, not noise).

## Decision

**Reject the new telemetry module.** `logError` (server, DB-first) and `reportError` (client, or internal fallback) remain the canonical API. Instead, deepen `logError` in place with an escalation option:

```ts
logError(source, message, context, { alert: true });
// writes system_logs AND pages PostHog with the same sanitized payload
```

The contract becomes: server code always `logError`; alertable server errors declare `{ alert: true }` (never a manual `logError` + `reportError` double call); client code uses `reportError`. Written into `global/logging-observability`.

Additionally, the two scrub walkers (`lib/logging/sanitizer.ts`, `lib/observability/scrub.ts`) are **unified into one core `scrub(value, policy)`** with sink policies as data (`DB_POLICY` keeps UUIDs as forensic audit ids; `POSTHOG_POLICY` redacts them, anti-enumeration), with a cross-sink parity test (key-redaction + pattern-redaction + deliberate UUID divergence) as the acceptance test. Pattern/key SSoT stays in `lib/sanitization/`.

## Considered options

- **New `lib/telemetry/` module with sinks (rejected):** maximal unification, but a universal interface hides the physics: client errors physically never reach `system_logs`, and the split import (`logError` server / `reportError` client) communicates that real architectural boundary (DB-first vs opt-in observability, ADR-0020/0022). This is the load-bearing reason; the migration cost (55+ call sites, two edit-time rules, standards, CLAUDE.md) was secondary and would NOT alone have blocked it while the template is in construction.
- **Document-only (rejected):** leaves the hand-duplicated escalation payloads in place.

## Consequences

- Future architecture reviews should NOT re-suggest a unified telemetry module while the dual API + `alert` option satisfies the observed needs; the reopening signal would be a third sink or a real cross-platform telemetry requirement.
