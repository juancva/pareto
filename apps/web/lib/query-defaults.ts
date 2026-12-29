import type { DefaultOptions } from "@tanstack/react-query";
import { CACHE_TIERS } from "@repo/hooks";

export const defaultQueryOptions: DefaultOptions = {
  queries: {
    staleTime: CACHE_TIERS.STANDARD,
    gcTime: typeof window === "undefined" ? undefined : CACHE_TIERS.GC,
    retry: 1,
  },
};
