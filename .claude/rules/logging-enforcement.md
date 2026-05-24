---
paths:
  - "app/api/**"
  - "pages/api/**"
  - "supabase/functions/**"
  - "lib/services/**"
  - "lib/logging/**"
---

# Logging Enforcement

Remind about DB logging (`lib/logging/`) when writing server-side code. Skip if project has no `lib/logging/`.

## Patterns to check

| Pattern | Expected logging | Severity |
|---|---|---|
| `try/catch` without `logError()` | `logError(source, message, context)` | should-fix |
| External API call without `logIntegration()` | `logIntegration({ service, direction, ... })` | should-fix |
| State transition without `logAudit()` | `logAudit({ action, entityType, beforeData, afterData })` | nice-to-have |
| User mutation without `logAudit()` | `logAudit({ userId, action, entityType, entityId })` | nice-to-have |

## Industry escalation

Read CLAUDE.md `## Logging Strategy` for app type. `fintech`/`healthcare`: all mandatory. `saas`/`marketplace`: system+integration mandatory, audit recommended. `internal-tool`: system mandatory, rest nice-to-have.

## Session-start onboarding

If `lib/logging/` exists but CLAUDE.md has no `## Logging Strategy`: offer to add the section (ask app type + compliance).

## Rules

- Non-blocking, bundled at end of response. One reminder per pattern per file per session.
- Only new code in diff, not existing untouched code. Skip: client-side, tests, type definitions, `lib/logging/` itself.
- Edge Functions (Deno) cannot import `lib/logging/`; they call RPCs directly.
- Sister rule: `.claude/rules/log-sanitization.md` (PII/secret filtering for the same logging calls; presence enforcement here, content enforcement there).
