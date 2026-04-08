/**
 * TanStack Query client for Blueprint mobile.
 *
 * Uses CACHE_TIERS from @blueprint/hooks for consistent cache behavior across platforms.
 */
import { QueryClient } from "@tanstack/react-query";
import { CACHE_TIERS } from "@blueprint/hooks";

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
