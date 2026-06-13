---
TITLE: Sentry Provider
AI_CONTEXT: Load when adding deep error debugging in production. Phase 2 complement to PostHog.
DEPENDENCIES:
  - ../posthog/README.md
TECH:
  - sentry
  - nextjs
STATUS: not-implemented
---

# Sentry Provider — Phase 2 (Production)

Sentry is the Phase 2 complement to PostHog for apps that reach production with real users. Add it when you need distributed tracing, advanced breadcrumbs, cron monitoring, or uptime checks.

PostHog is the primary observability tool (Phase 1). See `infrastructure/posthog/README.md`.

## When to Add Sentry

- App forked from boilerplate is in production with real users
- PostHog error tracking is insufficient for debugging complex cross-service issues
- You need cron monitoring or uptime checks
- You need Sentry's AI Autofix for automatic PR generation (paid plans only)

## What to Document When Implemented

- SDK: `@sentry/nextjs`
- DSN and environment config
- Source maps upload (build step)
- Integration with `reportError()` in `lib/observability/index.ts`
- Performance monitoring: tracing, transactions
- Alert rules and notification channels

## Related Standards

- See `.claude/skills/project-standards/reference/observability-logging.md`
