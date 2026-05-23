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

Redact any object key that matches these tokens (case-insensitive, partial match):

```ts
// apps/web/lib/logging/sanitizer.ts
const SENSITIVE_KEYS = [
  "passw",       // password, passwd, password_confirmation
  "email",       // email, email_address
  "token",       // token, access_token, refresh_token, id_token
  "secret",      // secret, client_secret, webhook_secret
  "_key",        // api_key, stripe_key, supabase_key
  "salt",        // password salt
  "certificate", // TLS/SSL certificates
  "otp",         // one-time password
  "ssn",         // Social Security Number
  "cvv",         // Credit card verification value
  "cvc",         // Credit card code (alternate spelling)
  "authorization", // Authorization header value
  "cookie",      // Session cookies
  "credit_card", // Credit card number
  "card_number", // Credit card number (alternate)
] as const;

const REDACTED = "[REDACTED]";

export function sanitize(obj: unknown): unknown {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(sanitize);

  return Object.fromEntries(
    Object.entries(obj as Record<string, unknown>).map(([key, value]) => {
      const isSensitive = SENSITIVE_KEYS.some((pattern) =>
        key.toLowerCase().includes(pattern)
      );
      return [key, isSensitive ? REDACTED : sanitize(value)];
    })
  );
}
```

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
| `email` | Redact | PII |
| `password` | Redact | Secret |
| `token` | Redact | Secret |
| `action` | Keep | Describes what happened |
| `duration_ms` | Keep | Performance metric |
| `status_code` | Keep | HTTP outcome |
| `stripe_price_id` | Keep | No sensitive pattern match |
| `api_key` | Redact | `_key` pattern matches |
| `user_agent` | Keep | No sensitive pattern |

## Test Coverage

```ts
// apps/web/lib/logging/__tests__/sanitizer.test.ts
import { sanitize } from "../sanitizer";

describe("sanitize", () => {
  it("redacts password fields", () => {
    const result = sanitize({ password: "secret123", action: "login" });
    expect(result).toEqual({ password: "[REDACTED]", action: "login" });
  });

  it("redacts nested sensitive fields", () => {
    const result = sanitize({ user: { email: "user@example.com", id: "abc" } });
    expect(result).toEqual({ user: { email: "[REDACTED]", id: "abc" } });
  });

  it("redacts partial key matches", () => {
    const result = sanitize({ refresh_token: "tok_xxx" });
    expect(result).toEqual({ refresh_token: "[REDACTED]" });
  });

  it("keeps non-sensitive fields untouched", () => {
    const result = sanitize({ userId: "abc-123", duration_ms: 42 });
    expect(result).toEqual({ userId: "abc-123", duration_ms: 42 });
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
