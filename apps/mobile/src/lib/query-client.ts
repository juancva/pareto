/**
 * TanStack Query client for Blueprint mobile.
 *
 * Uses CACHE_TIERS from @blueprint/hooks for consistent cache behavior across platforms.
 *
 * Wires focusManager and onlineManager to mobile-native signals:
 * - focusManager -> AppState (refetch when app returns to foreground)
 * - onlineManager -> NetInfo (pause/resume queries on network changes)
 *
 * Standards:
 * - react-query/mobile-query-client
 * - frontend/mobile-offline-sync
 */
import NetInfo from "@react-native-community/netinfo";
import { focusManager, onlineManager, QueryClient } from "@tanstack/react-query";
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
// Focus manager: refetch when app returns to foreground
// ---------------------------------------------------------------------------
focusManager.setEventListener((handleFocus) => {
  const subscription = AppState.addEventListener(
    "change",
    (status: AppStateStatus) => {
      handleFocus(status === "active");
    },
  );
  return () => subscription.remove();
});

// ---------------------------------------------------------------------------
// Online manager: pause queries when device goes offline, resume when back
// ---------------------------------------------------------------------------
onlineManager.setEventListener((setOnline) => {
  const unsubscribe = NetInfo.addEventListener((state) => {
    setOnline(Boolean(state.isConnected));
  });
  return unsubscribe;
});
