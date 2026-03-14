---
TITLE: PostHog Provider
AI_CONTEXT: Load when configuring observability, error tracking, analytics, feature flags, or session replay.
DEPENDENCIES: []
TECH:
  - posthog
  - nextjs
STATUS: active
---

# PostHog Provider — Primary Observability

PostHog is the primary observability tool for all boilerplate forks. Provides error tracking, product analytics, session replay, feature flags, A/B testing, surveys, and LLM analytics in a single SDK.

## Architecture

All application code uses the centralized observability API (`lib/observability/`). No file outside this directory should import `posthog-js` or `posthog-node` directly.

```
lib/observability/
  index.ts            -- Public API: reportError, trackEvent, identifyUser, resetUser
  posthog-client.ts   -- Client-side PostHog init (internal)
  posthog-server.ts   -- Server-side PostHog init (internal)
  flags.ts            -- Feature flags helper (client + server)
```

## Environment Variables

| Variable | Scope | Purpose |
|----------|-------|---------|
| `NEXT_PUBLIC_POSTHOG_KEY` | Client + Server | Project API key |
| `NEXT_PUBLIC_POSTHOG_HOST` | Client + Server | PostHog host (default: `https://us.i.posthog.com`) |
| `POSTHOG_API_KEY` | Build-time only | Personal API key for source maps upload |
| `POSTHOG_PROJECT_ID` | Build-time only | Project ID for source maps |

## MCP Server

PostHog MCP enables Claude Code to query errors, analytics, and feature flags directly. Configured in `.mcp.json`.

Setup: `npx @posthog/wizard@latest mcp add` or manually configure `.mcp.json` with a personal API key.

## Capabilities Used

- Error tracking (autocapture + `reportError()`)
- Session replay
- Product analytics (`trackEvent()`)
- Feature flags (`lib/observability/flags.ts`)
- User identification (`identifyUser()` / `resetUser()`)
- Source maps upload (via `@posthog/nextjs-config`)

## Related

- Phase 2 complement: `infrastructure/sentry/README.md`
- Standards: `agent-os/standards/global/logging-observability.md`
