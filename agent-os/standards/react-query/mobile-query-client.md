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

## HMR / Fast Refresh idempotency

Module-level side effects in `query-client.ts` execute on EVERY Fast Refresh cycle during development. `AppState.addEventListener` and `NetInfo.addEventListener` do not auto-unsubscribe, so reloads accumulate duplicate listeners that fire `focusManager.setFocused()` and `onlineManager.setOnline()` multiple times per event.

**Pattern: extract bridges into an idempotent setup function with a module-level flag:**

```ts
// apps/mobile/src/lib/query-client.ts
let bridgesInstalled = false;

export function setupQueryClientBridges(): void {
  if (bridgesInstalled) return;
  bridgesInstalled = true;

  AppState.addEventListener("change", (status) => {
    focusManager.setFocused(status === "active");
  });

  NetInfo.fetch()
    .then((state) => {
      onlineManager.setOnline(state.isConnected !== false);
    })
    .catch(() => {
      onlineManager.setOnline(true); // assume online on error
    });

  NetInfo.addEventListener((state) => {
    onlineManager.setOnline(state.isConnected !== false);
  });
}
```

Call `setupQueryClientBridges()` from the root layout's `useEffect` (not from the module level):

```tsx
// apps/mobile/src/app/_layout.tsx
useEffect(() => {
  setupQueryClientBridges();
}, []);
```

This ensures bridges install once per process lifetime (not per HMR cycle) while keeping the root layout as the explicit lifecycle owner.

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
  onlineManager.setOnline(state.isConnected !== false);
});
```

`onlineManager.setOnline(false)` pauses all queries. When connectivity returns, queries refetch automatically.

### NetInfo cold-start seeding

The first `NetInfo.addEventListener` emission can be `null` (unknown connectivity state) — for example, before the OS has finished evaluating the network on cold start. Without seeding, React Query starts in the default "online" state, which is correct, but the first listener event may flip it to `null`-online-unknown before the real state arrives.

**Seed the initial state explicitly before subscribing:**

```ts
// Seed initial online state (catches the cold-start null window)
NetInfo.fetch()
  .then((state) => {
    onlineManager.setOnline(state.isConnected !== false);
  })
  .catch(() => {
    onlineManager.setOnline(true); // network API unavailable — assume online
  });

// Then subscribe to live changes
NetInfo.addEventListener((state) => {
  onlineManager.setOnline(state.isConnected !== false);
});
```

**Use `isConnected !== false` (not `=== true` or `?? true`):**

| Value | `=== true` | `!== false` | `?? true` |
|-------|-----------|------------|----------|
| `true` (connected) | ✅ online | ✅ online | ✅ online |
| `false` (disconnected) | ❌ offline | ✅ offline | ❌ online (bug) |
| `null` (unknown) | ❌ offline | ✅ online (safe default) | ✅ online |

`=== true` treats `null` as offline, blocking all queries during the cold-start window. `!== false` is the correct idiom: only treat explicitly `false` as offline; unknown state defaults to online.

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
- Extract `AppState` + `NetInfo` wiring into `setupQueryClientBridges()` with a `bridgesInstalled` flag to prevent Fast Refresh double-subscription
- Call `setupQueryClientBridges()` from the root layout's `useEffect`, not from module level
- Seed initial online state with `NetInfo.fetch()` before subscribing to avoid the cold-start `null` window
- Use `isConnected !== false` (not `=== true` or `?? true`) so unknown state defaults to online, not offline

## See also

- `agent-os/standards/frontend/mobile-offline-sync.md` — NetInfo + MMKV cache persistence setup
- `agent-os/standards/frontend/mobile-auth-flow.md` — AppState handling paired with focusManager
- `agent-os/standards/frontend/mobile-testing-strategy.md` — P2 tests for offline/reconnect behavior
