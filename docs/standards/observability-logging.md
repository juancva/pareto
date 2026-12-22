# Observability & logging

**Scope:** DB-first logging layer, PostHog opt-in observability, sanitizer, error code taxonomy.
**Cross-links:** response envelope shape -> `supabase-rpc-rls.md` | security principles -> user skill `security-principles.md`

---

## 1. Two-layer architecture (ADR-0022)

| Layer         | Path                          | Status           | What it does                                                |
| ------------- | ----------------------------- | ---------------- | ----------------------------------------------------------- |
| DB logging    | `apps/web/lib/logging/`       | Always-on        | Persists to `system_logs`; no vendor dep; queryable via SQL |
| Observability | `apps/web/lib/observability/` | Opt-in (PostHog) | Error tracking, product analytics, session replay           |

The browser cannot write to the log tables: `log_event()` runs only for `service_role`, so nobody can flood them with a public key. Browser code reports with `reportError()`.

PostHog is **OFF on localhost** by default. Set `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` for QA sessions.

```ts
// ✅ GOOD: always-on DB logging + opt-in observability
import { logError } from "@/lib/logging";

try {
  await processPayment(data);
} catch (error) {
  // DB, always-on. `alert` also sends it to PostHog, so do not call reportError() too.
  void logError("payment.process", error.message, { orderId }, { alert: true });
  return { data: null, error: "internal_error" };
}

// ❌ BAD: direct vendor import outside the layer
import posthog from "posthog-js"; // never outside lib/observability/
posthog.capture("error", { message: error.message });
```

---

## 2. Logging functions (apps/web/lib/logging/index.ts)

| Function                                      | Status        | When                                                                                                                 |
| --------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------- |
| `logError(source, message, context?)`         | **MANDATORY** | every server `catch` that handles an error; pass `{ alert: true }` as the fourth argument when a human must be paged |
| `logAudit({ userId, action, entityType, … })` | Recommended   | mutations, admin actions                                                                                             |
| `logIntegration({ service, direction, … })`   | Recommended   | external API calls                                                                                                   |
| `logAnalytics({ userId, eventName, … })`      | Recommended   | key business events                                                                                                  |

The log tables accept writes from the server only: their RPCs reject `anon` and `authenticated`. In a Client Component use `reportError()`.

Skipping `logError()` in a server catch block is a defect. The other three are best-effort, instrument them whenever possible.

---

## 3. Observability functions (lib/observability/)

```ts
// Available exports (apps/web/lib/observability/index.ts)
reportError(error: unknown, context?: Record<string, unknown>): void
trackEvent(name: string, properties?: Record<string, unknown>): void
identifyUser(userId: string, traits?: Record<string, unknown>): void
resetUser(): void

// Event naming: domain.action, lowercase dot-separated
// ✅ GOOD: 'order.created', 'auth.failed', 'file.uploaded'
// ❌ BAD:  'OrderCreated', 'order_created', 'created-order'
```

Track userId (UUID) only. **Never track PII** (email, phone, name) in events.

---

`captureException` of `posthog-node` takes the distinct id second and the properties third. Properties passed second are lost without an error.

## 4. Parameter sanitizer

Do not call `sanitize()` before a logging call: every function in `apps/web/lib/logging/index.ts` already runs it on its payload. Call it yourself only when you persist user data by another path. An exception to that rule needs the owner's approval, recorded as a count for that file in `eslint-suppressions.json` (`testing-tooling.md` § Lint and size limits); a comment alone does not authorize it.

**Behavior** (`apps/web/lib/sanitization/`; the key list is `keys.ts`):

- Keys that contain `passw`, `token`, `secret`, `_key`, `phone`, `address`, `cookie` and similar: value replaced with `[REDACTED]`
- Keys that contain `email`: masked as `jua***@example.com`; fully redacted with `LOG_STRICT_PII=true` (HIPAA/PCI)
- Emails and JWTs inside free text, including the log message: replaced with `[REDACTED]`
- `logAudit` keeps the full email only with `unsafeAuditFullEmail` (ADR-0122)
- Never redacted: `idempotency_key`, `request_id`, `trace_id`
- One scrubber cleans both destinations with a policy each: the database keeps UUIDs, PostHog does not
- Objects and arrays are walked to depth 16, cycle-safe; JSON inside strings is parsed and scrubbed too
- Edge Functions do not have this sanitizer. Their `logger` (`supabase/functions/_shared/logger.ts`) replaces email addresses with `[REDACTED]` and nothing else, so never pass it a token or a link

Tests at `apps/web/tests/unit/logging/sanitizer.test.ts` are mandatory (P1 priority).

**Enforcement note:** Sanitization is the only deterministic guard. Presence of `logError()` is enforced by convention; no AST-level presence guard exists. Reviewers enforce it during code review.

---

## 5. Canonical error taxonomy

This file owns the error code catalog. The response envelope shape (how codes travel to clients) lives in `supabase-rpc-rls.md`. The table below is the single source of truth; the legacy `RES` prefix is retired.

### Error code structure

```
PREFIX_NNN
Prefix = domain (2-5 chars uppercase)
NNN    = sequential within domain (3 digits)
```

| Prefix  | Domain          | HTTP status | Example                               |
| ------- | --------------- | ----------- | ------------------------------------- |
| `AUTH`  | Authentication  | 401         | `AUTH_001`, Invalid credentials       |
| `AUTHZ` | Authorization   | 403         | `AUTHZ_001`, Insufficient permissions |
| `VAL`   | Validation      | 400         | `VAL_001`, Invalid input format       |
| `BIZ`   | Business logic  | 409/422     | `BIZ_001`, Insufficient balance       |
| `PAY`   | Payments        | 402/422     | `PAY_001`, Payment failed             |
| `RATE`  | Rate limiting   | 429         | `RATE_001`, Too many requests         |
| `SYS`   | System/internal | 500         | `SYS_001`, Service unavailable        |
| `EMAIL` | Email delivery  | none        | `EMAIL_004`, Provider not configured  |

### HTTP status decision guide

| Status     | When                              | Code prefix |
| ---------- | --------------------------------- | ----------- |
| 200 + null | Optional lookup, no data found    | (no error)  |
| 200 + []   | List/search, zero results         | (no error)  |
| 400        | Validation failure                | `VAL_*`     |
| 401        | Not authenticated                 | `AUTH_*`    |
| 403        | Authenticated, not authorized     | `AUTHZ_*`   |
| 404        | Required resource by ID not found | varies      |
| 409/422    | Business rule violation           | `BIZ_*`     |
| 429        | Rate limit                        | `RATE_*`    |
| 500        | Unexpected server error           | `SYS_*`     |

**200 + null rule:** optional lookups (e.g., `GET /sessions/latest?provider=X`) return 200 + null, not 404. Clients treat 404 as an error. Document the null contract in the endpoint description.

### Error object shape

```ts
// Owned by supabase-rpc-rls.md (envelope); this is only the error sub-object:
{ code: 'VAL_001', message: 'Email is required', field?: 'email' }
// Frontend: map code to action (field error, toast, or generic fallback)
```

---

## 6. User-facing error sanitization

```ts
// ❌ BAD: leaks internal details to caller
logError("edge.invoke", rawMessage);
return { error: { message: rawMessage } }; // leaks

// ✅ GOOD: log raw, return generic
logError("edge.invoke", rawMessage, { functionName });
return { data: null, error: { code: "SYS_001", message: "An error occurred. Please try again." } };
```

Rules:

- Never expose SQL errors, table names, column names, or stack traces to the client
- `handleError` (`packages/db/src/errors.ts`) shows a message only if it is in `ERROR_MESSAGES` or `AUTH_ERROR_MESSAGES`; anything else becomes the generic one. To show a new message add it to one of those maps: a string written in a hook does not appear
- Combine "invalid email" + "invalid password" into one message (prevents user enumeration)
- Use fixed `id` on `toast.error()` to prevent stacking from rapid events

---

## 7. Not built

There is no health endpoint, no `health_check` RPC and no correlation id (`x-request-id`) in this repo. Do not write code that assumes them.

---

## 8. Instrumentation checklist (per feature)

- [ ] Every server `catch` that handles an error: `logError()`, with `{ alert: true }` when a person must know. Never `reportError()` as well
- [ ] Every key user action: `trackEvent('domain.action', { entityId })`
- [ ] Every new route: `error.tsx` boundary calling `reportError()`
- [ ] No direct `posthog-js`/`posthog-node`/`@sentry/*` outside `lib/observability/`
- [ ] No PII in event properties (userId UUID only)
- [ ] Toast messages user-friendly; raw errors never reach the UI
