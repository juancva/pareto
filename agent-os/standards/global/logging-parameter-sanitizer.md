---
name: Logging Parameter Sanitizer
description: Filter PII and sensitive fields from server logs before persisting or sending to observability. Wrap logError/logAudit with sanitization.
domain: global
tech: [nextjs, supabase, nodejs]
status: accepted
---

# Logging Parameter Sanitizer

Server-side logging functions (`logError`, `logAudit`, `logIntegration`) MUST redact
sensitive fields before persisting to the database or sending to observability providers.

Without sanitization, user-submitted inputs (login forms, profile updates, payment forms)
can land in `system_logs` with raw PII or secrets attached to the error context.

Source: synthesis.md CP-03 / SE-02 (build-new reverse engineering, 2026-05-23).
Pattern adapted from Rails `config/initializers/filter_parameter_logging.rb` in build-new.

## Canonical Sensitive Field List

Redact any object key that matches these tokens (case-insensitive, partial substring match). Two tiers:

**Full-mask tier** -> value replaced by `"[REDACTED]"`:

```
# Auth / secrets
passw, passcode, pin_code, mfa_code, token, secret,
_key, crypt, salt, certificate, otp, authorization,
bearer, cookie, security_answer

# Identity / fintech PII
ssn, national_id, tax_id, dob, birthdate, birth_date,
phone, address, street, postal, zipcode,
iban, swift, account_number, routing,
cvv, cvc, credit_card, card_number
```

**Allowlist (exact-match, never redact)** -> correlation tokens that match `_key` substring but are NOT secrets:

```
idempotency_key, idempotency-key, request_id, trace_id
```

**Partial-mask tier** -> `jua***@example.com` shape (keeps first 3 chars of local part + domain), or full redact when `LOG_STRICT_PII=true`:

```
email   // email, email_address, user_email, contact_email
```

Reference implementation: `apps/web/lib/logging/sanitizer.ts` — since ADR-0135 a thin DB-policy applier; the traversal lives in the unified core `apps/web/lib/sanitization/scrub.ts` (shared with the PostHog applier `apps/web/lib/observability/scrub.ts`, policies as data). Tests: `apps/web/tests/unit/logging/sanitizer.test.ts` + parity `apps/web/tests/unit/sanitization/scrub-parity.test.ts`.

```ts
// Canonical sanitize() signature
export function sanitize(input: unknown): unknown;
export const REDACTED = "[REDACTED]";
```

Behavior:
- Recursively traverses nested objects and arrays
- Returns primitives unchanged (except strings, see below)
- **Strings** are regex-scrubbed for embedded emails and JWTs (defense in depth: catches `message: "Reset for juan@x.com"` and stringified JWT payloads)
- **JSON-shaped strings** (start with `{` or `[`) are parsed, sanitized, and re-stringified (closes the bypass where callers pass `JSON.stringify(payload)`)
- Email keys checked BEFORE the secret list so `email_address` partial-masks instead of being caught by `"address"`
- Allowlisted keys (`idempotency_key`, `request_id`, `trace_id`) preserved exactly so audit-trail correlation survives redaction
- Cycle-safe via path-based ancestor tracking (siblings sharing the same legitimate object are preserved; only true ancestor cycles return `"[REDACTED]"`)
- Depth ceiling at 16 (defensive); past the ceiling values return `"[REDACTED]"`
- Email match falls back to `"[REDACTED]"` when the value is not a parseable `local@domain` string

### Email partial mask: why and when to override

Default partial mask lets support engineers correlate a customer-reported issue with `system_logs` without joining on `user_id`. Set `LOG_STRICT_PII=true` in environments where:

- A compliance auditor inspects raw log dumps (HIPAA, PCI-DSS strict mode)
- Logs are forwarded to a third-party sink without contractual PII protection
- The product domain forbids any PII in logs by policy

## Integration with Logging Functions

Wrap the context argument in all logging functions:

```ts
// apps/web/lib/logging/index.ts (modified)
import { sanitize } from "./sanitizer";

export async function logError(
  error: Error,
  context?: Record<string, unknown>
) {
  const safeContext = context ? sanitize(context) : undefined;
  // ... existing logError implementation with safeContext
}

export async function logAudit(
  action: string,
  context?: Record<string, unknown>
) {
  const safeContext = context ? sanitize(context) : undefined;
  // ... existing logAudit implementation with safeContext
}

export async function logIntegration(
  provider: string,
  context?: Record<string, unknown>
) {
  const safeContext = context ? sanitize(context) : undefined;
  // ... existing logIntegration implementation with safeContext
}
```

## What Gets Redacted vs Kept

| Field | Action | Why |
|-------|--------|-----|
| `userId` | Keep | Non-sensitive identifier |
| `email` | Partial mask (`jua***@example.com`) | PII, but mask preserves debug correlation |
| `password` | Redact `[REDACTED]` | Secret |
| `token` | Redact | Secret |
| `action` | Keep | Describes what happened |
| `duration_ms` | Keep | Performance metric |
| `status_code` | Keep | HTTP outcome |
| `stripe_price_id` | Keep | No sensitive pattern match |
| `api_key` | Redact | `_key` pattern matches |
| `user_agent` | Keep | No sensitive pattern |

## Test Coverage

Tests live at `apps/web/tests/unit/logging/sanitizer.test.ts` (P1 priority: logging is the security/audit trail; PII leaks are silent compliance incidents). Required coverage groups:

1. Sensitive key matching: exact, substring, case-insensitive, token/secret/key/cvv/ssn/otp variants, authorization/cookie/card fields
2. Email partial mask: standard `user@example.com`, short local part, `email_address` substring, malformed fallback to `[REDACTED]`
3. `LOG_STRICT_PII=true` strict-mode override
4. Non-sensitive fields untouched (`userId`, `action`, `duration_ms`)
5. Nesting and arrays
6. Defensive bounds: cycles, depth ceiling

Example assertion:

```ts
it("partial-masks email by default", () => {
  expect(sanitize({ email: "juancamilo@example.com" })).toEqual({
    email: "jua***@example.com",
  });
});
```

## Rules

- `sanitize()` MUST be applied to every `context` argument before it reaches the DB or PostHog.
- The `SENSITIVE_KEYS` list is the canonical source of truth. Add new patterns when a new PII type is identified.
- Never log raw request bodies from auth endpoints without sanitization.
- Test coverage for `sanitize()` is mandatory (security-critical utility).
- The redaction value is always `"[REDACTED]"` (not `null`, not `undefined`), to distinguish from genuinely absent fields.
- See also: `global/logging-observability` for logging structure and levels.
- See also: `global/error-sanitization` for sanitizing error messages exposed to users.
- See also: `global/data-privacy` for broader PII handling rules.
