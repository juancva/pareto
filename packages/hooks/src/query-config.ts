export const CACHE_TIERS = {
  REALTIME: 0,
  FRESH: 30 * 1000,
  STANDARD: 60 * 1000,
  STABLE: 5 * 60 * 1000,
  GC: 10 * 60 * 1000,
} as const;
