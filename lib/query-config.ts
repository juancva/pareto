/** Cache freshness tiers for React Query staleTime. Import these — never use inline numbers. */
export const CACHE_TIERS = {
  /** Realtime-backed or polling data */
  REALTIME: 0,
  /** Fast-changing: admin lists, active sessions */
  FRESH: 30 * 1000,
  /** Moderate: user data, search results */
  STANDARD: 60 * 1000,
  /** Slow-changing: settings, feature flags, lookups */
  STABLE: 5 * 60 * 1000,
  /** Garbage collection: how long inactive queries stay in memory */
  GC: 10 * 60 * 1000,
} as const;
