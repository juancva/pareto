# Implementation Notes: build-new log-sanitizer

Plan: `docs/research/2026-05-23-handoffs/04-log-sanitizer.md`
Started: 2026-05-23 20:00
Branch: `feat/build-new-log-sanitizer` (worktree `trees/build-new-log-sanitizer`)

## Design decisions

### 20:05 - Email partial mask vs full redact

Chose partial mask `jua***@example.com` (keep first 3 of local part + domain) as default, with `LOG_STRICT_PII=true` env var to force full `[REDACTED]`.

Why: lets debugging correlate logs with user reports (e.g., a support ticket from `juan@x.com` lines up with logs that show `jua***@x.com`) without exposing the full address. The memory file `log-sanitization-strategy.md` proposed this; the handoff prompt confirmed it. The standard previously prescribed full mask only; updating it as part of this change.

### 20:08 - Tests live in `tests/unit/logging/`, not `lib/logging/`

Departed from plan/standard which both referenced `apps/web/lib/logging/sanitizer.test.ts` or `__tests__/sanitizer.test.ts`. Pareto's actual convention groups tests under `apps/web/tests/unit/<domain>/` and an existing `logging/logging.test.ts` is already there. Followed the project convention over the spec wording.

### 20:10 - Cycle guard + depth bound

Added `WeakSet` cycle detection and `MAX_DEPTH=16` ceiling. Without them, a request body that JSON-stringified itself (rare but possible via error objects with circular `cause`) would stack-overflow inside `sanitize()` and kill the request after logging started, defeating the "logging never crashes app flow" contract on line 4 of `index.ts`.

### 20:12 - Wire affects 4 RPC payload paths

`logError/logWarn/logInfo/logDebug` share `logSystem` so one sanitize call covers them all. `logAudit` has two JSON-typed fields (`beforeData`, `afterData`); both wrapped. `logAnalytics` wraps `properties`. `logIntegration` has `requestSummary` / `responseSummary` typed as `string` today, but I wrapped them via `sanitizeJson` anyway: if a future caller passes a stringified JSON-with-objects (likely once integrations log full payloads), the wrap is a no-op for the string case and protects against the upgrade. Cost: 0 perf, 0 behavior change.

## Tradeoffs

### 20:14 - Substring match vs exact keyword match

Kept substring (`"passw"` matches `password`, `password_confirmation`, `passwd`). Trade-off accepted: a legitimate field `password_changed_at` would also redact (false positive). Reasoning: timestamps redacted to `[REDACTED]` is harmless to debugging; PII leak is permanent. Documented limitation in sanitizer.ts JSDoc.

## Open questions

None blocking. Two items deferred to security-reviewer in `/full-review-loop`:

1. Should we also redact keys containing `"address"` (postal/street)? Currently not in canonical list. Build-new doesn't redact it either.
2. Should `requestSummary` / `responseSummary` switch type from `string` to `unknown` so integration callers can pass objects directly (and sanitizer can actually parse them)? Out of scope for this PR; would touch every integration caller.
