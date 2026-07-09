---
paths:
  - "apps/web/app/api/**"
  - "apps/web/pages/api/**"
  - "supabase/functions/**"
  - "apps/web/lib/actions/**"
  - "apps/web/lib/**/server-actions.ts"
  - "apps/web/lib/logging/**"
---

# Logging Enforcement

Enforced patterns: `logError()`, `logIntegration()`, `logAudit()`, `logAnalytics()` calls for server-side code. Full HOW + escalation matrix: the `project-standards` skill (`observability-logging`).

**`logError()` is mandatory** in every `try/catch` block. Skip: client-side, tests, type definitions, `lib/logging/` itself.
