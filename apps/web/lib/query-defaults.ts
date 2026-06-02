/**
 * Shared React Query default options.
 *
 * Imported by BOTH:
 *  - get-query-client.ts  (server-side QueryClient, one per request via React cache())
 *  - query-provider.tsx   (browser-side QueryClient singleton)
 *
 * Keeping them in sync here prevents drift between the server-prefetched payload
 * and the client hydration expectations (staleTime mismatch = unnecessary refetch
 * after hydration).
 */
import type { DefaultOptions } from "@tanstack/react-query";
import { CACHE_TIERS } from "@pareto/hooks";

export const defaultQueryOptions: DefaultOptions = {
  queries: {
    staleTime: CACHE_TIERS.STANDARD,
    gcTime: CACHE_TIERS.GC,
    retry: 1,
    refetchOnWindowFocus: false,
  },
};
