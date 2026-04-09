# Mobile Observability

Never import `posthog-react-native` or `@sentry/react-native` directly in components. Always call through the four-function wrapper at `apps/mobile/src/lib/observability.ts`, which matches the web `lib/observability/` signatures exactly so cross-platform hooks can call either.

## Wrapper contract

The wrapper lives at `apps/mobile/src/lib/observability.ts` and exposes the same four functions as the web wrapper:

```ts
// Same signatures as apps/web/lib/observability/index.ts
export function reportError(error: Error, context?: Record<string, unknown>): void
export function trackEvent(event: string, properties?: Record<string, unknown>): void
export function identifyUser(userId: string, traits?: Record<string, unknown>): void
export function resetUser(): void
```

Never import `posthog-react-native` directly in components or hooks. Always go through the wrapper. This is enforced by the `monorepo-import-guard` rule, which blocks direct platform SDK imports in packages.

## Setup

Install in `apps/mobile` only (not in packages):

```bash
pnpm --filter @blueprint/mobile add posthog-react-native
```

Initialize in the root layout before any navigation:

```tsx
// apps/mobile/src/app/_layout.tsx
import PostHog from "posthog-react-native";

// Initialize once at app startup
PostHog.initAsync(process.env.EXPO_PUBLIC_POSTHOG_KEY!, {
  host: process.env.EXPO_PUBLIC_POSTHOG_HOST ?? "https://app.posthog.com",
  disabled: process.env.EXPO_PUBLIC_OBSERVABILITY_ENABLED !== "true",
});
```

## Environment gating

Observability is OFF by default. Set `EXPO_PUBLIC_OBSERVABILITY_ENABLED=true` in `.env.local` for QA environments:

```
# apps/mobile/.env.local
EXPO_PUBLIC_POSTHOG_KEY=phc_xxx
EXPO_PUBLIC_POSTHOG_HOST=https://app.posthog.com
EXPO_PUBLIC_OBSERVABILITY_ENABLED=true   # omit or set to false in dev
```

## Wrapper implementation pattern

```ts
// GOOD: wrapper file — all SDK calls go here, components never import posthog-react-native
// apps/mobile/src/lib/observability.ts
import PostHog from "posthog-react-native";

const enabled = process.env.EXPO_PUBLIC_OBSERVABILITY_ENABLED === "true";

export function reportError(error: Error, context?: Record<string, unknown>): void {
  if (!enabled) return;
  PostHog.capture("$exception", {
    $exception_message: error.message,
    $exception_type: error.name,
    ...context,
  });
}

export function trackEvent(event: string, properties?: Record<string, unknown>): void {
  if (!enabled) return;
  PostHog.capture(event, properties);
}

export function identifyUser(userId: string, traits?: Record<string, unknown>): void {
  if (!enabled) return;
  PostHog.identify(userId, traits);
}

export function resetUser(): void {
  if (!enabled) return;
  PostHog.reset();
}
```

```ts
// BAD: direct SDK import in a component — breaks web/shared hooks and bypasses env gating
import PostHog from "posthog-react-native";
PostHog.capture("button_pressed"); // no env gate, no web parity
```

## When NOT to apply

- Test files may mock the wrapper directly: `jest.mock("@/lib/observability")`.
- If the project disables observability entirely (no PostHog account), skip installation but keep the four no-op function stubs so cross-platform hooks compile without changes.

## Sentry (optional)

If adding Sentry, install `@sentry/react-native` in `apps/mobile` only. Wrap it behind the same `reportError()` function -- callers never import Sentry directly:

```ts
import * as Sentry from "@sentry/react-native";

export function reportError(error: Error, context?: Record<string, unknown>): void {
  if (!enabled) return;
  Sentry.captureException(error, { extra: context });
  PostHog.capture("$exception", { ... }); // both providers via one call
}
```

## Rules

- Never import `posthog-react-native` or `@sentry/react-native` directly in components
- Use `EXPO_PUBLIC_OBSERVABILITY_ENABLED` (not `NEXT_PUBLIC_`) for mobile gating
- The four wrapper functions must match web signatures exactly (cross-platform hooks can call either)
- Initialize PostHog before Expo Router renders: in root layout, before `<Slot>`
- `disabled: true` in development prevents local events from polluting production analytics

## See also

- `integrations/observability-environment` (env var conventions and gating strategy)
- `frontend/mobile-auth-flow` (auth events that should call `identifyUser` / `resetUser`)
- `.claude/rules/monorepo-import-guard.md` (rule that enforces no direct SDK imports in packages)
- `apps/web/lib/observability/index.ts` (web counterpart with identical signatures)
