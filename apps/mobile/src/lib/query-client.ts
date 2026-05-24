/**
 * TanStack Query client for Pareto mobile.
 *
 * Uses CACHE_TIERS from @pareto/hooks for consistent cache behavior across platforms.
 *
 * Bridges (focusManager + onlineManager) are wired via `setupQueryClientBridges()`,
 * which MUST be called once from the root layout inside a `useEffect`. This avoids
 * module-level side effects that Fast Refresh / HMR can double-subscribe and makes
 * the bridges testable.
 *
 * Persistence: AsyncStorage via @tanstack/react-query-persist-client.
 * - Only STABLE and STATIC tier queries are persisted (not auth.* or DYNAMIC).
 * - Cache is busted on app version bump (dehydratedState.mutations is excluded).
 * - AsyncStorage is Expo Go compatible; no native rebuild required.
 * - MMKV is faster but requires a Dev Client build; use it when shipping production.
 *
 * Standards:
 * - react-query/mobile-query-client
 * - frontend/mobile-offline-sync
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import {
  focusManager,
  onlineManager,
  QueryClient,
} from "@tanstack/react-query";
import {
  persistQueryClient,
  type Persister,
} from "@tanstack/react-query-persist-client";
import { CACHE_TIERS } from "@pareto/hooks";
import { AppState, type AppStateStatus } from "react-native";

const CACHE_KEY = "pareto-query-cache";
/** 24 hours; older entries are considered stale and discarded on restore. */
const MAX_CACHE_AGE_MS = 1000 * 60 * 60 * 24;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: CACHE_TIERS.STABLE,
      gcTime: CACHE_TIERS.GC,
      retry: 2,
      refetchOnWindowFocus: false, // Mobile uses AppState, not window focus
    },
  },
});

// ---------------------------------------------------------------------------
// Persistence: AsyncStorage persister
// ---------------------------------------------------------------------------

/**
 * AsyncStorage-backed persister. Satisfies the Persister interface directly
 * without an extra package. JSON serialization is synchronous-safe because
 * AsyncStorage is the official React Native async KV store (Expo Go compatible).
 *
 * If upgrading to a production app with react-native-mmkv installed, replace
 * this implementation with MMKV.getString/set/delete for synchronous access.
 */
const asyncStoragePersister: Persister = {
  persistClient: async (client) => {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(client));
  },
  restoreClient: async () => {
    const data = await AsyncStorage.getItem(CACHE_KEY);
    if (!data) return undefined;
    return JSON.parse(data);
  },
  removeClient: async () => {
    await AsyncStorage.removeItem(CACHE_KEY);
  },
};

/**
 * S7-EC08: clear RQ in-memory cache + AsyncStorage persisted cache on sign-out.
 *
 * The "auth"-prefix exclusion in persistQueryClient only protects auth queries
 * from being rehydrated for the wrong user. Profile + admin queries DO persist
 * and would flash User A's data while User B's network response is in flight
 * on a shared device. Calling this on SIGNED_OUT prevents that flash.
 *
 * Fire-and-forget: AsyncStorage.removeItem is async but auth flow does not
 * await it. queryClient.clear() is sync.
 */
export function clearPersistedCache(): void {
  queryClient.clear();
  void AsyncStorage.removeItem(CACHE_KEY);
}

/**
 * Allowlist of query-key root segments that are safe to persist to AsyncStorage.
 *
 * Rationale: AsyncStorage is readable on rooted/jailbroken devices. Queries
 * whose root key is NOT in this set may contain PII (emails, names, audit
 * entries) that must not be stored at rest.
 *
 * Safe to persist (public/static-ish data, no user PII):
 *   - app-settings: global feature flags and configuration
 *   - legal: terms of service and privacy policy pages
 *
 * Excluded (contain PII or sensitive data):
 *   - auth: session tokens managed by expo-secure-store
 *   - profile: user email, name, avatar URL
 *   - notifications: user-scoped notification preferences and history
 *   - admin-users: full user list with emails (admin only)
 *   - admin-audit-logs: action audit trail with user identifiers
 *
 * When adding new query key roots, default to excluded unless the data
 * is confirmed free of PII and safe to persist indefinitely.
 */
const PERSISTABLE_QUERY_KEYS = new Set(["app-settings", "legal"]);

/**
 * Wire cache persistence. Call once at app startup (after queryClient is
 * created but before the first query fires). Returns a cleanup function.
 *
 * Buster: app version so a new release discards stale persisted data that
 * may no longer match the current query shape.
 */
export function setupQueryPersistence(buster?: string): () => void {
  const [unsubscribe] = persistQueryClient({
    queryClient,
    persister: asyncStoragePersister,
    maxAge: MAX_CACHE_AGE_MS,
    buster: buster ?? "1.0.0",
    dehydrateOptions: {
      shouldDehydrateQuery: (query) => {
        if (query.state.status !== "success") return false;
        const root = Array.isArray(query.queryKey)
          ? query.queryKey[0]
          : query.queryKey;
        return typeof root === "string" && PERSISTABLE_QUERY_KEYS.has(root);
      },
    },
  });

  return unsubscribe;
}

// ---------------------------------------------------------------------------
// Bridges: focusManager (AppState) + onlineManager (NetInfo)
// ---------------------------------------------------------------------------

let bridgesInstalled = false;

/**
 * Wire focusManager + onlineManager to mobile-native signals. Idempotent:
 * subsequent calls are no-ops so Fast Refresh / HMR cannot double-subscribe.
 *
 * - focusManager -> AppState (refetch when app returns to foreground)
 * - onlineManager -> NetInfo (pause/resume queries on network changes)
 *
 * Must be called once from the root layout inside a useEffect. The returned
 * cleanup tears down both subscriptions and clears the manager listeners so
 * a subsequent setup() call after Fast Refresh starts from a clean slate.
 */
export function setupQueryClientBridges(): () => void {
  if (bridgesInstalled) {
    return () => {};
  }
  bridgesInstalled = true;

  // Focus: treat only "active" as focused. "inactive" (iOS transitional state)
  // and "background" count as blurred. Capture the AppState subscription
  // outside the setEventListener closure so the outer cleanup can remove it.
  let focusSubscription: { remove: () => void } | null = null;
  focusManager.setEventListener((handleFocus) => {
    focusSubscription = AppState.addEventListener(
      "change",
      (status: AppStateStatus) => {
        handleFocus(status === "active");
      },
    );
    return () => focusSubscription?.remove();
  });

  // Online: seed initial state from NetInfo.fetch() to avoid a cold-start
  // window where queries are paused as "offline" before the first change event.
  // Treat `isConnected === null` (unknown) as online to avoid false-negatives.
  let netInfoUnsubscribe: (() => void) | null = null;
  onlineManager.setEventListener((setOnline) => {
    NetInfo.fetch()
      .then((state) => {
        setOnline(state.isConnected !== false);
      })
      .catch(() => {
        // If NetInfo.fetch() fails, assume online so queries can run.
        setOnline(true);
      });

    netInfoUnsubscribe = NetInfo.addEventListener((state) => {
      setOnline(state.isConnected !== false);
    });
    return () => netInfoUnsubscribe?.();
  });

  return () => {
    // Tear down native listeners explicitly. We do NOT swap the manager's
    // setEventListener callback back to a default: that would require a stable
    // typed no-op and the only consumer is the unmount of the root layout,
    // which only fires on full app teardown.
    focusSubscription?.remove();
    focusSubscription = null;
    netInfoUnsubscribe?.();
    netInfoUnsubscribe = null;
    bridgesInstalled = false;
  };
}
