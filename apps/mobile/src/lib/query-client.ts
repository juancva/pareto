/**
 * TanStack Query client for Blueprint mobile.
 *
 * Uses CACHE_TIERS from @blueprint/hooks for consistent cache behavior across platforms.
 *
 * Bridges (focusManager + onlineManager) are wired via `setupQueryClientBridges()`,
 * which MUST be called once from the root layout inside a `useEffect`. This avoids
 * module-level side effects that Fast Refresh / HMR can double-subscribe and makes
 * the bridges testable.
 *
 * Standards:
 * - react-query/mobile-query-client
 * - frontend/mobile-offline-sync
 */
import NetInfo from "@react-native-community/netinfo";
import {
  focusManager,
  onlineManager,
  QueryClient,
} from "@tanstack/react-query";
import { CACHE_TIERS } from "@blueprint/hooks";
import { AppState, type AppStateStatus } from "react-native";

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
 * Must be called once from the root layout inside a useEffect.
 */
export function setupQueryClientBridges(): () => void {
  if (bridgesInstalled) {
    return () => {};
  }
  bridgesInstalled = true;

  // Focus: treat only "active" as focused. "inactive" (iOS transitional state)
  // and "background" count as blurred.
  focusManager.setEventListener((handleFocus) => {
    const subscription = AppState.addEventListener(
      "change",
      (status: AppStateStatus) => {
        handleFocus(status === "active");
      },
    );
    return () => subscription.remove();
  });

  // Online: seed initial state from NetInfo.fetch() to avoid a cold-start
  // window where queries are paused as "offline" before the first change event.
  // Treat `isConnected === null` (unknown) as online to avoid false-negatives.
  onlineManager.setEventListener((setOnline) => {
    NetInfo.fetch()
      .then((state) => {
        setOnline(state.isConnected !== false);
      })
      .catch(() => {
        // If NetInfo.fetch() fails, assume online so queries can run.
        setOnline(true);
      });

    const unsubscribe = NetInfo.addEventListener((state) => {
      setOnline(state.isConnected !== false);
    });
    return unsubscribe;
  });

  return () => {
    bridgesInstalled = false;
  };
}
