---
description: "Sanitize PII/secrets before logError/logAudit/logIntegration/logAnalytics calls. PII in logs is a silent compliance risk not visible until audit."
paths: ["apps/web/**/*.ts", "apps/web/**/*.tsx", "apps/mobile/**/*.ts", "apps/mobile/**/*.tsx", "packages/**/*.ts"]
standards:
  - global/logging-parameter-sanitizer
---

# Log Sanitization

When writing code that calls `logError`, `logAudit`, `logIntegration`, or `logAnalytics` with arguments that may contain user-supplied input, apply field-level sanitization before logging. PII and secrets in logs are a silent security incident: they are not visible until a log audit and cannot be deleted from most log sinks.

## Trigger

You are writing or editing TypeScript that calls any of these functions with an `extras`, `metadata`, `params`, or similar object argument:

- `logError(source, message, context?, opts?)` (`opts.alert: true` = alertable error, also pages PostHog with the same sanitized payload; ADR-0135)
- `logAudit(payload)`
- `logIntegration(payload)`
- `logAnalytics(payload)`

## Sensitive field names (redact automatically)

Any object key that matches (case-insensitive, substring match):

```
password, passw, email, token, secret, _key, crypt, salt,
certificate, otp, ssn, cvv, cvc, authorization, bearer
```

## When `apps/web/lib/logging/sanitizer.ts` exists

Use the `sanitize()` wrapper:

```typescript
import { sanitize } from "@/lib/logging/sanitizer";

logError("Auth failure", sanitize({ email: user.email, attempt: n }));
// logs: { email: "***", attempt: 3 }
```

## When `sanitizer.ts` does NOT exist yet

Manually redact before logging:

```typescript
logError("Auth failure", {
  email: "[REDACTED]",
  attempt: n,
});
```

## Flag format (should-fix)

When you write a logging call that passes a potentially sensitive field without sanitization:

```
[log-sanitization: should-fix] logError called with {email} field unsanitized.
PII in logs is a silent compliance risk.
Use sanitize() from @/lib/logging/sanitizer or manually redact before logging.
```

## Reference implementation

Brian Casel's `build-new` uses Rails `filter_parameters`:

```ruby
Rails.application.config.filter_parameters += [
  :passw, :email, :secret, :token, :_key,
  :crypt, :salt, :certificate, :otp, :ssn, :cvv, :cvc
]
```

Pareto equivalent: `apps/web/lib/logging/sanitizer.ts` — a thin DB-policy applier over the unified scrub core `apps/web/lib/sanitization/scrub.ts` (one walker, sink policies as data: DB preserves UUIDs, PostHog redacts them; ADR-0135). Keys/patterns SSoT: `apps/web/lib/sanitization/`. Standard: `agent-os/standards/global/logging-parameter-sanitizer.md`.

## Skip when

- The logged object is explicitly non-user-sourced (e.g., pure internal counts, durations)
- The field name does not match any sensitive pattern
- User explicitly annotates the call with `// log-sanitization: ok: {reason}`

## SSoT standard

`agent-os/standards/global/logging-parameter-sanitizer.md`

## Cross-refs

- Logging enforcement rule: `~/.claude/rules/logging-enforcement.md`
- Logging strategy: `lib/logging/` (always-on baseline)
- Memory: capture via `/capture-knowledge` if a session-specific strategy is needed
