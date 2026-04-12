---
TITLE: Observability Architecture
AI_CONTEXT: Load when working on error tracking, analytics, feature flags, or PostHog integration
DEPENDENCIES:
  - ../technical-inventory/db-functions.md
  - ../../decisions/0005-posthog-first-sentry-phase-two.md
TECH: [posthog, nextjs]
STATUS: active
---

# Observability architecture

## Centralized API

All observability calls go through `lib/observability/index.ts`, which exports four functions:

- `reportError` -- captures errors with context
- `trackEvent` -- records analytics events
- `identifyUser` -- associates a user with future events
- `resetUser` -- clears the current user identity (call on logout)

No code outside `lib/observability/` should import `posthog-js` or `posthog-node` directly. This keeps the provider swappable and prevents accidental SDK misuse.

## Internal implementation

PostHog is the opt-in provider that activates when env vars are set. DB logging (4 tables via `lib/logging/`) is the always-on baseline. See [ADR-0022](../../decisions/0022-posthog-optional-db-logging-default.md). When active, PostHog provides:

| Environment | Package | Notes |
|-------------|---------|-------|
| Client-side | `posthog-js` | Loaded via `PostHogProvider` |
| Server-side | `posthog-node` | Used in Edge Functions, Route Handlers, Server Actions |

Sentry is planned as a Phase 2 complement for production apps (not installed in the boilerplate).

## Provider setup

`PostHogProvider` lives at `components/providers/posthog-provider.tsx` and wraps the root layout. It initializes `posthog-js` with project-level configuration.

## Feature flags

`lib/observability/flags.ts` provides two helpers:

- `getFeatureFlag(flagKey)` -- client-side evaluation
- `getFeatureFlagServer(flagKey)` -- server-side evaluation (uses `posthog-node`)

## Source maps

`@posthog/nextjs-config` handles source map uploads with conditional config: the upload step is skipped when PostHog environment variables are not set. This allows local development without a PostHog project.

## Error boundary

`app/error.tsx` calls `reportError()` on unhandled React errors, ensuring they reach PostHog automatically.

## PostHog MCP

`.mcp.json` is configured with the PostHog MCP server for AI-assisted debugging via Claude Code.

## Known quirks

### `posthog-node` captureException signature

```ts
// Correct
posthog.captureException(error, distinctId, additionalProperties);

// Wrong -- second argument is distinctId (string), NOT a properties object
posthog.captureException(error, { source: "api" }); // BUG
```

### Defaults version

Use `"2026-01-30"` (latest) when initializing the client. This version includes the SSR hydration fix for Next.js.

*Last updated: 2026-03-24*
