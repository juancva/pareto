# Expo Router Error Boundaries

**Rule:** Export a named `ErrorBoundary` function from every layout file in `apps/mobile/src/app/`. Root and authenticated layouts MUST have one; report every caught error via `reportError()` from `@/lib/observability`. Use a shared `ErrorBoundaryScreen` component to avoid duplicating the fallback UI across layouts.

## GOOD / BAD

```tsx
// BAD: no ErrorBoundary export — errors crash the whole app silently
// apps/mobile/src/app/(app)/_layout.tsx
export default function AppLayout() {
  return <Slot />;
}

// GOOD: shared ErrorBoundaryScreen component — DRY across root + (app) layouts
export function ErrorBoundary(props: Omit<ErrorBoundaryScreenProps, "boundary">) {
  return <ErrorBoundaryScreen {...props} boundary="(app)" />;
}
export default function AppLayout() {
  return <Tabs />;
}
```

## Shared ErrorBoundaryScreen component

Extract the fallback UI into a single shared component to avoid duplicating error boundary logic across layout files:

```tsx
// apps/mobile/src/components/error-boundary-screen.tsx
import { Link } from "expo-router";
import React, { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import { reportError } from "@/lib/observability";

const MAX_RETRIES = 3;

export interface ErrorBoundaryScreenProps {
  error: unknown;   // unknown, not Error — Expo Router can throw non-Error values
  retry: () => void;
  boundary: string; // e.g., "root", "(app)"
}

function normalizeError(error: unknown): Error {
  if (error instanceof Error) return error;
  return new Error(String(error));
}

export function ErrorBoundaryScreen({ error, retry, boundary }: ErrorBoundaryScreenProps) {
  const normalized = normalizeError(error);
  const [retryCount, setRetryCount] = React.useState(0);
  const canRetry = retryCount < MAX_RETRIES;

  useEffect(() => {
    reportError(normalized, { boundary });
  }, [normalized.message, boundary]);

  return (
    <View
      className="flex-1 items-center justify-center bg-background px-6 gap-4"
      accessibilityRole="alert"
    >
      <Text className="text-foreground text-lg font-semibold text-center">
        Something went wrong
      </Text>
      {__DEV__ && (
        <Text className="text-muted-foreground text-xs text-center font-mono">
          {normalized.message}
        </Text>
      )}
      {canRetry && (
        <Pressable
          onPress={() => { setRetryCount((c) => c + 1); retry(); }}
          className="bg-primary rounded-md px-4 py-2"
          accessibilityRole="button"
          accessibilityLabel="Try again"
        >
          <Text className="text-primary-foreground font-medium">Try again</Text>
        </Pressable>
      )}
      <Link href="/" className="text-muted-foreground text-sm">
        Go to home
      </Link>
    </View>
  );
}
```

**Each layout delegates to the shared component:**

```tsx
// apps/mobile/src/app/_layout.tsx (root)
export function ErrorBoundary(props: Omit<ErrorBoundaryScreenProps, "boundary">) {
  return <ErrorBoundaryScreen {...props} boundary="root" />;
}

// apps/mobile/src/app/(app)/_layout.tsx (authenticated)
export function ErrorBoundary(props: Omit<ErrorBoundaryScreenProps, "boundary">) {
  return <ErrorBoundaryScreen {...props} boundary="(app)" />;
}
```

## Design decisions captured from Pareto audit

| Decision | Wrong | Correct | Why |
|----------|-------|---------|-----|
| Error type | `error: Error` | `error: unknown` | Expo Router can throw non-Error values; normalizeError() handles both |
| Retry cap | Unlimited | `MAX_RETRIES = 3` | Prevents infinite retry loop on unrecoverable errors |
| Raw message in prod | Shown to user | `__DEV__` gate only | Never expose stack/message to production users |
| A11y | Missing | `accessibilityRole="button/alert"` | Required for screen readers |
| Navigation link | `href="/(app)"` | `href="/"` | `/(app)` requires auth; logged-out users get an auth loop |

## Basic pattern (single layout, without shared component)

Export `ErrorBoundary` from any layout file to catch errors in that route segment:

```tsx
// src/app/(app)/_layout.tsx
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <View accessibilityRole="alert">
      <Text>Something went wrong.</Text>
      <Button title="Try again" onPress={retry} accessibilityRole="button" />
    </View>
  );
}
```

## Placement strategy

| Layout | What it catches | When to add |
|--------|----------------|-------------|
| `src/app/_layout.tsx` | App-wide errors (providers, root crashes) | Always |
| `src/app/(app)/_layout.tsx` | Authenticated section errors | Always |
| `src/app/(auth)/_layout.tsx` | Auth flow errors | When auth forms are complex |
| Individual screen | Screen-specific errors | For high-risk screens only |

## Integration with observability

Always call `reportError()` in the error boundary. Expo Router does not automatically forward errors to PostHog or Sentry:

```tsx
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  // Use useEffect to avoid calling reportError on every render
  React.useEffect(() => {
    reportError(error, { boundary: "route-name", stack: error.stack });
  }, [error]);

  return <FallbackUI onRetry={retry} />;
}
```

## Recovery UX requirements

Every `ErrorBoundary` must include:

1. A human-readable error message (never raw error.message to end users in production)
2. A retry button that calls the `retry` prop
3. A fallback navigation option (e.g., "Go to home") for unrecoverable errors

```tsx
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  const router = useRouter();

  return (
    <View className="bg-background flex-1 items-center justify-center gap-4 p-6">
      <Text className="text-foreground text-lg font-semibold">Something went wrong</Text>
      <Pressable onPress={retry} className="bg-primary rounded-md px-4 py-2">
        <Text className="text-primary-foreground font-medium">Try again</Text>
      </Pressable>
      <Pressable onPress={() => router.replace("/(app)")} >
        <Text className="text-muted-foreground text-sm">Go to home</Text>
      </Pressable>
    </View>
  );
}
```

## Pareto with Next.js error.tsx

| Next.js | Expo Router equivalent |
|---------|----------------------|
| `app/(app)/error.tsx` | `src/app/(app)/_layout.tsx` exports `ErrorBoundary` |
| `app/global-error.tsx` | `src/app/_layout.tsx` exports `ErrorBoundary` |
| `reset()` function | `retry()` prop |

## Rules

- Root layout (`_layout.tsx`) and authenticated layout (`(app)/_layout.tsx`) MUST export `ErrorBoundary`
- Use a shared `ErrorBoundaryScreen` component across layouts; never duplicate the fallback UI
- Type the `error` parameter as `unknown` (not `Error`); use `normalizeError()` to convert
- Cap retries with `MAX_RETRIES = 3`; hide the retry button after the cap is reached
- Gate `error.message` behind `__DEV__`; never expose raw error messages to production users
- Always call `reportError()` inside a `useEffect` keyed on `[error.message, boundary]`
- Navigation fallback must use `href="/"` (not `/(app)/` or a route-group path) to avoid auth loops for logged-out users
- Add `accessibilityRole="button"` on the retry Pressable and `accessibilityRole="alert"` on the root View

## See also

- `agent-os/standards/frontend/mobile-observability.md` — observability wrapper (`reportError` implementation)
- `agent-os/standards/frontend/mobile-testing-strategy.md` — P0 test requirements for error boundary screens
- `agent-os/standards/frontend/expo-router-patterns.md` — layout and routing conventions
