# Mobile Offline Sync

**Rule:** Wire `NetInfo` to React Query's `onlineManager` and `AppState` to `focusManager` once at app startup. Persist the React Query cache with MMKV. All offline mutations must implement `onError` rollback.

## GOOD / BAD

```ts
// BAD: no offline detection — React Query keeps firing requests while offline
export const queryClient = new QueryClient();

// GOOD: NetInfo wired to onlineManager; pauses refetches when offline
import NetInfo from "@react-native-community/netinfo";
import { onlineManager } from "@tanstack/react-query";
NetInfo.addEventListener((state) => {
  onlineManager.setOnline(state.isConnected ?? true);
});
export const queryClient = new QueryClient();
```

## Dependency setup

```bash
pnpm --filter @blueprint/mobile add @react-native-community/netinfo
pnpm --filter @blueprint/mobile add @tanstack/react-query-persist-client
pnpm --filter @blueprint/mobile add react-native-mmkv  # or @react-native-async-storage/async-storage
```

MMKV is preferred for persisting React Query cache (synchronous, faster than AsyncStorage).

## NetInfo + onlineManager

Wire NetInfo to React Query's `onlineManager` once at app startup:

```ts
// apps/mobile/src/lib/query-client.ts (or root layout)
import NetInfo from "@react-native-community/netinfo";
import { onlineManager } from "@tanstack/react-query";

NetInfo.addEventListener((state) => {
  onlineManager.setOnline(state.isConnected ?? true);
});
```

When `onlineManager.setOnline(false)`, React Query pauses all background refetches and queued mutations. When connectivity returns, all paused queries refetch automatically.

## AppState + focusManager

Pair NetInfo with AppState-based focus management (complement, not replacement):

```ts
import { AppState } from "react-native";
import { focusManager } from "@tanstack/react-query";

AppState.addEventListener("change", (status) => {
  focusManager.setFocused(status === "active");
});
```

## Persisting the cache with MMKV

Persist query cache to survive app restarts:

```ts
import { MMKV } from "react-native-mmkv";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { persistQueryClient } from "@tanstack/react-query-persist-client";

const storage = new MMKV();

const persister = createSyncStoragePersister({
  storage: {
    getItem: (key) => storage.getString(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  },
});

persistQueryClient({
  queryClient,
  persister,
  maxAge: 1000 * 60 * 60 * 24, // 24 hours
});
```

## Optimistic updates offline strategy

For mutations while offline:

1. Use optimistic updates to update the local cache immediately
2. Queue the mutation via `queryClient.getMutationCache()`; React Query retries on reconnect
3. When `onlineManager.setOnline(true)` fires, pending mutations execute

```ts
useMutation({
  mutationFn: createItem,
  onMutate: async (newItem) => {
    await queryClient.cancelQueries({ queryKey: ["items"] });
    const previous = queryClient.getQueryData(["items"]);
    queryClient.setQueryData(["items"], (old: Item[]) => [...old, newItem]);
    return { previous }; // context for rollback
  },
  onError: (_err, _newItem, context) => {
    queryClient.setQueryData(["items"], context?.previous); // rollback
  },
  onSettled: () => {
    queryClient.invalidateQueries({ queryKey: ["items"] });
  },
});
```

## Reconnect refetch trigger

React Query automatically refetches when `onlineManager.setOnline(true)`. Combine with `focusManager` for double coverage (app comes to foreground AND connectivity restores):

```ts
// Both are set up once at app startup; not per-component
NetInfo.addEventListener(state => onlineManager.setOnline(state.isConnected ?? true));
AppState.addEventListener("change", status => focusManager.setFocused(status === "active"));
```

## Rules

- NetInfo + `onlineManager` is mandatory for any app with offline support
- `AppState` + `focusManager` complements but does not replace NetInfo
- MMKV is preferred over AsyncStorage for cache persistence (synchronous reads, 10x faster)
- `maxAge` for persisted cache should not exceed 24 hours for authenticated data
- Optimistic updates must always implement `onError` rollback; offline mutations can fail silently

## See also

- `agent-os/standards/react-query/mobile-query-client.md` — query client configuration for mobile (stale times, focusManager, onlineManager)
- `agent-os/standards/frontend/mobile-testing-strategy.md` — P2 test tier covers offline behavior
- `agent-os/standards/frontend/mobile-auth-flow.md` — AppState handling in auth context
