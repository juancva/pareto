# Expo Router Error Boundaries

**Rule:** Export a named `ErrorBoundary` function from every layout file in `apps/mobile/src/app/`. Root and authenticated layouts MUST have one; report every caught error via `reportError()` from `@/lib/observability`.

## GOOD / BAD

```tsx
// BAD: no ErrorBoundary export — errors crash the whole app silently
// apps/mobile/src/app/(app)/_layout.tsx
export default function AppLayout() {
  return <Slot />;
}

// GOOD: ErrorBoundary exported alongside layout — catches errors in this segment
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  React.useEffect(() => {
    reportError(error, { boundary: "(app)" });
  }, [error]);
  return <FallbackUI onRetry={retry} />;
}
export default function AppLayout() {
  return <Slot />;
}
```

## Basic pattern

Export `ErrorBoundary` from any layout file to catch errors in that route segment:

```tsx
// apps/mobile/src/app/(app)/_layout.tsx
import { ErrorBoundary } from "expo-router";
import { View, Text, Pressable } from "react-native";
import { reportError } from "@/lib/observability";

export { ErrorBoundary }; // re-export to activate

// OR: custom fallback UI
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  // Report to observability on mount
  reportError(error, { boundary: "(app)" });

  return (
    <View className="bg-background flex-1 items-center justify-center gap-4 p-6">
      <Text className="text-foreground text-lg font-semibold">Something went wrong</Text>
      <Text className="text-muted-foreground text-sm text-center">{error.message}</Text>
      <Pressable
        onPress={retry}
        className="bg-primary rounded-md px-4 py-2"
      >
        <Text className="text-primary-foreground font-medium">Try again</Text>
      </Pressable>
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
- Always call `reportError()` inside the boundary (errors are otherwise invisible in production)
- Always provide a `retry` button; never show a dead-end error screen
- Never show raw `error.message` to users in production (log it, show a generic message)
- Use `useEffect` to call `reportError`; do not call it during render

## See also

- `agent-os/standards/frontend/mobile-observability.md` — observability wrapper (`reportError` implementation)
- `agent-os/standards/frontend/mobile-testing-strategy.md` — P0 test requirements for error boundary screens
- `agent-os/standards/frontend/expo-router-patterns.md` — layout and routing conventions
