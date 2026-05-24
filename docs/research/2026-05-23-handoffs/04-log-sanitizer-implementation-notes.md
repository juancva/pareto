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

Resolved by `/full-review-loop` Pass 1:

1. ~~Should we also redact keys containing `"address"`?~~ YES. Added phone, address, street, postal, zipcode, dob, birth_date, national_id, tax_id, iban, swift, account_number, routing_number, security_answer, passcode, pin_code, mfa_code to canonical list (security-reviewer S1).
2. ~~Should `requestSummary` / `responseSummary` change type?~~ Deferred. Closed the bypass differently: sanitizer now detects JSON-shaped strings (start with `{` or `[`), parses, recurses, re-stringifies. Also regex-scrubs emails/JWTs from freeform strings. The type stays `string`; safety is enforced inside the wrapper. Type widening to `unknown` deferred to follow-up (touches all integration callers).

## Pass 1 review fixes (post-/full-review-loop)

Applied in same PR, all in-scope (`apps/web/lib/logging/` + standard + tests):

- **C1 (security):** `p_message` was unsanitized; 15+ callsites concatenate Resend/Supabase errors. Added `scrubMessage()` exported helper, wired into `logSystem` so `p_message` regex-scrubs emails + JWTs before persistence.
- **C2 (security):** `requestSummary` / `responseSummary` typed `string`; AI chat route already JSON.stringify'd payloads. Sanitizer now detects JSON-shaped strings and parses/recurses/re-stringifies. Defense in depth: also regex-scrubs raw strings.
- **S1 (security):** Canonical list missed fintech / identity PII. Added 17 keys (phone, address, dob, national_id, iban, etc.). Standard SSoT updated.
- **S1-code (code-review):** Substring `_key` matched `idempotency_key` (legitimate Stripe correlation token). Added `SAFE_KEYS` allowlist with exact-match exemption for `idempotency_key`, `idempotency-key`, `request_id`, `trace_id`.
- **S2-code (code-review):** WeakSet cycle guard was over-broad: any object referenced twice (legit shared ref) silently redacted on second occurrence. Changed to ancestor-based tracking (add on descent, delete on ascent). Test added pinning shared-ref preservation.
- **S4 (security) / P1 (perf):** `process.env.LOG_STRICT_PII` read on every email key. Moved to single read at top of `sanitize()` call, threaded through recursion. Accept `"true"`, `"1"`, `"yes"` (case-insensitive) as truthy. Tests added.
- **N2 (security):** Dropped redundant `sanitizeJson()` wrapper from `index.ts` (was no-op pass-through around `sanitize()`).
- **Pre-existing test:** `logging.test.ts` integration test for `logIntegration` updated to reflect new scrub behavior (email in `requestSummary` now becomes `[REDACTED]`).

Deferred to follow-up Linear ticket (out of scope for this PR):

- **S2 (security):** Unify with `apps/web/lib/observability/scrub.ts` into shared `lib/sanitization/`. Two parallel scrubbers with different rules is a drift risk.
- **N1 (security):** Configurable email prefix length (`LOG_EMAIL_MASK_PREFIX=1`) for small-population tenants where 3 chars enables re-identification.
- **P2 (perf):** Caller patterns audit (any `await logError(...)` on critical path adds RPC latency).
