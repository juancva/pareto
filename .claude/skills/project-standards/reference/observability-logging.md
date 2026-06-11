# Observability & logging

**Scope:** DB-first logging layer, PostHog opt-in observability, sanitizer, error code taxonomy, correlation IDs, health-check mechanism.
**Cross-links:** response envelope shape -> `reference/supabase-rpc-rls.md` | security principles -> user skill `security-principles.md` | PostHog MCP setup runbook -> `docs/operations-sop/observability-workflow.md`

---

## 1. Two-layer architecture (ADR-0022)

| Layer | Path | Status | What it does |
|-------|------|--------|--------------|
| DB logging | `apps/web/lib/logging/` | Always-on | Persists to `system_logs`; no vendor dep; queryable via SQL |
| Observability | `apps/web/lib/observability/` | Opt-in (PostHog) | Error tracking, product analytics, session replay |

PostHog is **OFF on localhost** by default. Set `NEXT_PUBLIC_OBSERVABILITY_ENABLED=true` for QA sessions.

```ts
// ✅ GOOD: always-on DB logging + opt-in observability
import { logError } from '@/lib/logging';
import { reportError } from '@/lib/observability';

try {
  await processPayment(data);
} catch (error) {
  logError('payment.process', error.message, { orderId });   // DB, always-on
  reportError(error, { source: 'checkout', userId });        // PostHog, opt-in
  toast.error('Payment failed. Please try again.');
}

// ❌ BAD: direct vendor import outside the layer
import posthog from 'posthog-js';  // never outside lib/observability/
posthog.capture('error', { message: error.message });
```

---

## 2. Logging functions (apps/web/lib/logging/index.ts)

| Function | Status | When |
|----------|--------|------|
| `logError(source, message, context?)` | **MANDATORY** | every server `catch` block |
| `logAudit(action, context?)` | Recommended | mutations, admin actions |
| `logIntegration(provider, context?)` | Recommended | external API calls |
| `logAnalytics(userId, eventName, props?)` | Recommended | key business events |

Skipping `logError()` in a server catch block is a defect. The other three are best-effort — instrument them whenever possible.

---

## 3. Observability functions (lib/observability/)

```ts
// Available exports (apps/web/lib/observability/index.ts)
reportError(error: Error, context?: Record<string, unknown>): void
trackEvent(name: string, properties?: Record<string, unknown>): void
identifyUser(userId: string, traits?: Record<string, unknown>): void
resetUser(): void
isFeatureEnabled(flag: string): boolean

// Event naming: domain.action, lowercase dot-separated
// ✅ GOOD: 'order.created', 'auth.failed', 'file.uploaded'
// ❌ BAD:  'OrderCreated', 'order_created', 'created-order'
```

Track userId (UUID) only. **Never track PII** (email, phone, name) in events.

---

## 4. Parameter sanitizer — mandatory before any persist

Every `context` argument passed to `logError`/`logAudit`/`logIntegration` MUST go through `sanitize()`.
The logging functions in `apps/web/lib/logging/index.ts` already wrap `context` — call them, don't bypass.

```ts
import { sanitize } from '@/lib/logging/sanitizer';
// Canonical signature:
export function sanitize(input: unknown): unknown;
export const REDACTED = "[REDACTED]";
```

**Sanitization behavior:**
- Full-redact keys matching: `passw`, `token`, `secret`, `_key`, `cvv`, `ssn`, `iban`, `authorization`, `cookie`, and related PII/fintech fields (see full list in `apps/web/lib/logging/sanitizer.ts`)
- Partial-mask emails: `jua***@example.com` (first 3 chars of local part + domain)
- Allowlisted (never redacted): `idempotency_key`, `request_id`, `trace_id`
- Recursively traverses objects/arrays; cycle-safe; depth ceiling at 16
- JSON-shaped strings are parsed, sanitized, and re-stringified (closes stringify bypass)
- Set `LOG_STRICT_PII=true` for HIPAA/PCI strict mode (emails fully redacted)

Tests at `apps/web/tests/unit/logging/sanitizer.test.ts` are mandatory (P1 priority).

**Enforcement note:** Sanitization is the surviving deterministic guard (FLAG #24 resolution). Presence of `logError()` is enforced by convention; no AST-level presence guard exists. Reviewers enforce it during code review.

---

## 5. Canonical error taxonomy (FLAG §B #10 reconciliation)

This file owns the error code catalog. The response envelope shape (how codes travel to clients) lives in `reference/supabase-rpc-rls.md`.

**Resolution of divergence:** error-taxonomy defined `AUTHZ/BIZ/SYS`; response-envelope draft used `RES`; error-sanitization used free-form strings. The table below is the single reconciled source of truth. The `RES` prefix is retired.

### Error code structure

```
PREFIX_NNN
Prefix = domain (2-5 chars uppercase)
NNN    = sequential within domain (3 digits)
```

| Prefix | Domain | HTTP status | Example |
|--------|--------|-------------|---------|
| `AUTH` | Authentication | 401 | `AUTH_001` — Invalid credentials |
| `AUTHZ` | Authorization | 403 | `AUTHZ_001` — Insufficient permissions |
| `VAL` | Validation | 400 | `VAL_001` — Invalid input format |
| `BIZ` | Business logic | 409/422 | `BIZ_001` — Insufficient balance |
| `PAY` | Payments | 402/422 | `PAY_001` — Payment failed |
| `RATE` | Rate limiting | 429 | `RATE_001` — Too many requests |
| `SYS` | System/internal | 500 | `SYS_001` — Service unavailable |

### HTTP status decision guide

| Status | When | Code prefix |
|--------|------|-------------|
| 200 + null | Optional lookup, no data found | (no error) |
| 200 + [] | List/search, zero results | (no error) |
| 400 | Validation failure | `VAL_*` |
| 401 | Not authenticated | `AUTH_*` |
| 403 | Authenticated, not authorized | `AUTHZ_*` |
| 404 | Required resource by ID not found | varies |
| 409/422 | Business rule violation | `BIZ_*` |
| 429 | Rate limit | `RATE_*` |
| 500 | Unexpected server error | `SYS_*` |

**200 + null rule:** optional lookups (e.g., `GET /sessions/latest?provider=X`) return 200 + null, not 404. Mobile clients treat 404 as an error. Document the null contract in the endpoint description.

### Error object shape

```ts
// Owned by reference/supabase-rpc-rls.md (envelope); this is only the error sub-object:
{ code: 'VAL_001', message: 'Email is required', field?: 'email' }
// Frontend: map code to action (field error, toast, or generic fallback)
```

---

## 6. User-facing error sanitization

```ts
// ❌ BAD: leaks internal details to caller
logError('edge.invoke', rawMessage);
return { error: { message: rawMessage } };  // leaks

// ✅ GOOD: log raw, return generic
logError('edge.invoke', rawMessage, { functionName });
return { data: null, error: { code: 'SYS_001', message: 'An error occurred. Please try again.' } };
```

Rules:
- Never expose SQL errors, table names, column names, or stack traces to the client
- Combine "invalid email" + "invalid password" into one message (prevents user enumeration)
- Use fixed `id` on `toast.error()` to prevent stacking from rapid events

---

## 7. Correlation IDs

Every request gets a unique `x-request-id`. Inject in `apps/web/lib/supabase/proxy.ts` if header absent; read-first in Edge Functions; include in every `system_logs` row; generate at call-site for client-initiated RPC calls that bypass the proxy.

```ts
// proxy.ts / Edge Function pattern
const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
await supabase.from('system_logs').insert({ ..., request_id: requestId });
```

⚠️ Never log `request_id` alongside PII — it's a trace token, not a user identifier.

---

## 8. Health-check mechanism

Every app MUST expose a health endpoint. The post-deploy runbook using it lives in `docs/operations-sop/`.

```ts
// apps/web/app/api/health/route.ts
export async function GET() {
  const db = await supabase.rpc('health_check').then(() => true).catch(() => false);
  return Response.json(
    { database: db, timestamp: new Date().toISOString() },
    { status: db ? 200 : 503 }
  );
}
```

The `health_check` RPC is a simple `SELECT 1`. Endpoint returns 200 when healthy, 503 when not. Wire it to your uptime monitor (UptimeRobot/Checkly).

---

## 9. Instrumentation checklist (per feature)

- [ ] Every `async` server operation: `try/catch` with `logError()` + `reportError()`
- [ ] Every key user action: `trackEvent('domain.action', { entityId })`
- [ ] Every new route: `error.tsx` boundary calling `reportError()`
- [ ] No direct `posthog-js`/`posthog-node`/`@sentry/*` outside `lib/observability/`
- [ ] No PII in event properties (userId UUID only)
- [ ] Toast messages user-friendly; raw errors never reach the UI

Post-deploy verification -> `docs/operations-sop/observability-workflow.md`.
