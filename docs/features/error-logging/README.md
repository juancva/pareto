---
TITLE: Error Logging
AI_CONTEXT: Load when implementing error tracking, system_logs, or observability.
DEPENDENCIES:
  - ../../infrastructure/posthog/README.md
  - ../../infrastructure/sentry/README.md
TECH:
  - sentry
  - supabase
STATUS: partial
---

# Error Logging

## Current State

PostHog error tracking is configured as the primary error service via the centralized observability layer (`lib/observability/`). Source maps upload is configured via `@posthog/nextjs-config`.

## What's Implemented

- `reportError()` — centralized function that sends errors to PostHog (client and server)
- Exception autocapture enabled via PostHog provider
- Source maps upload in production builds
- PostHog MCP for AI-assisted debugging with Claude Code

## What's Pending

- `system_logs` table: schema, retention, query patterns (DB-level fallback)
- `logError()` utility for Edge Functions (calls `reportError()` + writes to `system_logs`)
- Dual fallback: if PostHog fails, system_logs catches it (and vice versa)
- Structured logging: context fields (user_id, tenant_id, entity_id, action)
- Error categorization: severity levels, alerting thresholds
- Sentry (Phase 2): deep debugging complement for production apps

## Related Standards

- See `agent-os/standards/global/logging-observability.md`
- See `agent-os/standards/global/error-taxonomy.md`
