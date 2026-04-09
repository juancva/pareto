# React Query Mobile Query Client

**Rule:** Set `refetchOnWindowFocus: false` in the mobile `QueryClient`. Replace window-focus behavior with `AppState` + `focusManager`. Use `NetInfo` + `onlineManager` for offline detection. Default stale times must be longer than web equivalents.

## GOOD / BAD

```ts
// BAD: web defaults copied to mobile — window focus listener fires no-ops; stale times too short
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 0,
      refetchOnWindowFocus: true, // window doesn't exist in RN
    },
  },
});

// GOOD: window focus disabled; stale times conservative for battery
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: CACHE_TIERS.STABLE, // 5+ minutes
      refetchOnWindowFocus: false,   // mandatory for React Native
    },
  },
});
```

## Configuration

```ts
// apps/mobile/src/lib/query-client.ts
import { QueryClient } from "@tanstack/react-query";
import { CACHE_TIERS } from "@blueprint/hooks";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: CACHE_TIERS.STABLE,        // 5 minutes (conservative for mobile)
      gcTime: CACHE_TIERS.GC,               // garbage collection time
      retry: 2,
      refetchOnWindowFocus: false,          // MUST be false; window focus does not exist in RN
    },
  },
});
```

`refetchOnWindowFocus: false` is mandatory. React Query's window focus listener attaches to `document.addEventListener("visibilitychange")` which does not exist in React Native. Leaving it `true` causes no-ops but can trigger unexpected behavior.

## AppState-based refetch (replacement for window focus)

Refetch on app foreground instead of window focus:

```ts
import { AppState } from "react-native";
import { focusManager } from "@tanstack/react-query";

// In root layout or a dedicated hook (run once at app startup)
AppState.addEventListener("change", (status) => {
  focusManager.setFocused(status === "active");
});
```

`focusManager.setFocused(true)` triggers React Query's refetch-on-focus behavior when the app becomes active. This is the official TanStack recommendation for React Native.

## Stale time guidance

| Data type | Web staleTime | Mobile staleTime | Reason |
|-----------|--------------|-----------------|--------|
| Real-time | 0s | 0s | Realtime subscriptions handle updates |
| Dynamic | 30s | 60s | Battery + connectivity concerns |
| Stable | 5min | 10min | Reduces background refetches |
| Static | 1hr | Infinity | Config/lookup data, unlikely to change |

Mobile stale times are intentionally longer. Background refetches consume battery and cellular data.

## NetInfo integration for offline detection

When offline, pause background refetches:

```ts
import NetInfo from "@react-native-community/netinfo";
import { onlineManager } from "@tanstack/react-query";

// Subscribe once at app startup
NetInfo.addEventListener((state) => {
  onlineManager.setOnline(state.isConnected ?? true);
});
```

`onlineManager.setOnline(false)` pauses all queries. When connectivity returns, queries refetch automatically.

## CACHE_TIERS from @blueprint/hooks

The `CACHE_TIERS` constant is defined in `packages/hooks` and shared between web and mobile:

```ts
export const CACHE_TIERS = {
  REAL_TIME: 0,
  DYNAMIC: 30 * 1000,
  STABLE: 5 * 60 * 1000,
  GC: 10 * 60 * 1000,
} as const;
```

Override per-query with longer values on mobile when needed.

## Rules

- `refetchOnWindowFocus: false` is mandatory in the mobile query client
- Use `focusManager.setFocused()` with `AppState` as the focus replacement
- Use `onlineManager.setOnline()` with `NetInfo` for offline detection
- Default `staleTime` should use `CACHE_TIERS.STABLE` or longer (not `0`)
- The query client is a singleton (`export const queryClient = new QueryClient(...)`); safe on mobile (no Fluid Compute)

## See also

- `agent-os/standards/frontend/mobile-offline-sync.md` — NetInfo + MMKV cache persistence setup
- `agent-os/standards/frontend/mobile-auth-flow.md` — AppState handling paired with focusManager
- `agent-os/standards/frontend/mobile-testing-strategy.md` — P2 tests for offline/reconnect behavior
