---
TITLE: Utilities and Client Inventory
AI_CONTEXT: DRY Guard -- check before creating any new utility function or Supabase client variant.
DEPENDENCIES:
  - ./routes.md
TECH:
  - nextjs
  - supabase
---

# Utilities and Client Inventory

## Supabase Clients

Three client variants for different execution contexts. See `agent-os/standards/supabase/client-selection.md`.

| Client | File | When to Use |
|--------|------|-------------|
| Browser | `lib/supabase/client.ts` | `"use client"` components. Uses `createBrowserClient()` from `@supabase/ssr`. |
| Server | `lib/supabase/server.ts` | Server Components, Route Handlers, Server Actions. Uses `createServerClient()` with `cookies()`. Always create a new instance per function call (Fluid compute requirement). |
| Proxy | `lib/supabase/proxy.ts` | Called by `proxy.ts` middleware only. Handles session refresh via `getClaims()` and auth gate redirect. Uses `createServerClient()` with request/response cookie bridging. |

## General Utilities

| Function | File | Description |
|----------|------|-------------|
| `cn(...inputs)` | `lib/utils.ts` | Merges CSS class names via `clsx` + `tailwind-merge`. Use for conditional Tailwind classes. |
| `hasEnvVars` | `lib/utils.ts` | Boolean check for `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Tutorial utility -- can be removed when env is always configured. |

## Observability Utilities

Centralized API — all code uses these functions, never PostHog/Sentry directly.

| Function | File | Description |
|----------|------|-------------|
| `reportError(error, context?)` | `lib/observability/index.ts` | Reports errors to PostHog (client or server). Server-side requires `context.distinctId`; falls back to `"anonymous"`. |
| `trackEvent(name, properties?)` | `lib/observability/index.ts` | Tracks custom events. Server-side requires `properties.distinctId` — silently no-ops if missing. |
| `identifyUser(userId, traits?)` | `lib/observability/index.ts` | Associates the current user with a distinct ID and optional trait properties. |
| `resetUser()` | `lib/observability/index.ts` | Resets PostHog user identity (client-side only). Call on logout. |
| `getFeatureFlag(flagKey)` | `lib/observability/flags.ts` | Client-side feature flag check. Returns `boolean \| string \| undefined`. |
| `isFeatureEnabled(flagKey)` | `lib/observability/flags.ts` | Client-side boolean check if flag is active. |
| `getFeatureFlagServer(flagKey, distinctId)` | `lib/observability/flags.ts` | Server-side feature flag check (async). |
| `isFeatureEnabledServer(flagKey, distinctId)` | `lib/observability/flags.ts` | Server-side boolean check if flag is active (async). |

### Internal Observability Files (do not import directly)

| File | Description |
|------|-------------|
| `lib/observability/posthog-client.ts` | Returns the `posthog-js` singleton via `getPostHogClient()`. Initialization is handled by `PostHogProvider`. |
| `lib/observability/posthog-server.ts` | Returns a lazily-initialized `posthog-node` singleton via `getPostHogServer()`. Returns `null` when `NEXT_PUBLIC_POSTHOG_KEY` is unset. |

## Related Standards

- See `agent-os/standards/supabase/client-selection.md`
- See `agent-os/standards/supabase/session-proxy-pattern.md`
- See `agent-os/standards/global/logging-observability.md`
