import type { DefaultOptions } from "@tanstack/react-query";
import { CACHE_TIERS } from "@repo/hooks";

export const defaultQueryOptions: DefaultOptions = {
  queries: {
    staleTime: CACHE_TIERS.STANDARD,
    gcTime: CACHE_TIERS.GC,
    retry: 1,
    refetchOnWindowFocus: false,
  },
};
