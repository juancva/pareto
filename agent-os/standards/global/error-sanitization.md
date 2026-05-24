# Error Sanitization

Never log PII, secrets, or account IDs.

> **PostHog/Sentry references are opt-in.** `reportError()` is a no-op when no provider is configured. DB logging (`logError()`) is the always-on baseline. See ADR-0022.

## Centralized reportError() Pattern

```ts
// Import from the centralized observability layer
import { reportError } from '@/lib/observability';

// Usage in components, hooks, services:
try {
  await riskyOperation();
} catch (error) {
  reportError(error, { source: 'payment-form', userId });
}
```

- Import `reportError` from `@/lib/observability` -- never call PostHog or Sentry directly from components
- The observability layer handles dev vs production routing internally
- Set **alert severity**: `error` = page alert, `warn` = daily digest, `info` = weekly review

## No PII/Tokens in Logs

```ts
// BAD
console.log('User:', user.email, user.id);

// GOOD
console.log('User:', { hasUser: !!user, hasSession: !!session });
```

- Log `hasUser: !!user` not email/id
- Prefer `sessionStorage` over `localStorage` for any PII
- In production, strip all `console.log` with build tool

## Error Tracking Destination

| Environment | Where errors go | Setup |
|-------------|-----------------|-------|
| Development | Browser console | Built-in |
| Staging | PostHog (free tier) | `reportError()` from `lib/observability/` |
| Production | PostHog (primary) + Sentry (complement) | `reportError()` dispatches to configured providers |

## Edge Function Error-Only Responses

When invoking Edge Functions, the response may contain an `error` key without a `data` key. Log the raw error server-side but return a generic message to callers:

```ts
// BAD: leaks internal error to caller
if (data && typeof data === "object" && "error" in data) {
  return { data: null, error: { code: "EDGE_RESPONSE_ERROR", message: data.error } };
}

// GOOD: log raw error, return generic message
if (data && typeof data === "object" && "error" in data) {
  const rawMessage = typeof (data as Record<string, unknown>).error === "string"
    ? (data as Record<string, unknown>).error : "Unknown edge error";
  logError("invokeEdgeFunction.responseError", rawMessage, { functionName });
  return { data: null, error: { code: "EDGE_RESPONSE_ERROR", message: "Edge function returned an error. Please try again." } };
}
```

## Rules

- Toast messages: short, user-friendly, actionable
- Never expose: SQL errors, table names, column names, stack traces
- Never log: passwords, tokens, PII, full error objects in production
- Auth errors: re-throw transparently ("Unauthorized")
- Supabase errors: sanitize, log code only in dev
- Always include fallback: `error.message || 'Something went wrong'`
- Combine "invalid email" + "invalid password" into one generic message (prevents user enumeration)
- Deduplicate toasts with fixed `id` (prevents stacking from rapid events)
- See also: `logging-observability` standard for structured logging and Web Vitals
- See also: `security-first` for the 3-layer security model (auth + authorization + validation)
- See also: `global/logging-parameter-sanitizer` for the `SENSITIVE_KEYS` implementation that scrubs server log payloads (input side; this file covers output to users)
