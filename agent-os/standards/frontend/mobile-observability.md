# Mobile Observability

PostHog React Native setup and wrapper pattern for Blueprint mobile. Mirrors the web `lib/observability/` contract so the same function signatures work across platforms.

## Wrapper contract

The wrapper lives at `apps/mobile/src/lib/observability.ts` and exposes the same four functions as the web wrapper:

```ts
// Same signatures as apps/web/lib/observability/index.ts
export function reportError(error: Error, context?: Record<string, unknown>): void
export function trackEvent(event: string, properties?: Record<string, unknown>): void
export function identifyUser(userId: string, traits?: Record<string, unknown>): void
export function resetUser(): void
```

Never import `posthog-react-native` directly in components or hooks. Always go through the wrapper. This is enforced by the `monorepo-import-guard` rule which blocks direct platform SDK imports in packages.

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
- Initialize PostHog before Expo Router renders -- in root layout, before `<Slot>`
- `disabled: true` in development prevents local events from polluting production analytics
