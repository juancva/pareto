/**
 * In-memory rate limiter for Next.js Route Handlers (Node/Edge runtime).
 *
 * Mirrors the pattern from supabase/functions/_shared/rate-limit.ts.
 * Suitable for single-process deployments (Vercel Fluid Compute restarts the
 * store on cold starts, which is acceptable for abuse prevention, not billing).
 *
 * For distributed rate limiting (multi-region), replace with Upstash Redis.
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

const CLEANUP_INTERVAL_MS = 60_000;
/** Hard cap so a flood of distinct keys cannot inflate memory between scheduled cleanups. */
const MAX_STORE_SIZE = 10_000;
let lastCleanup = Date.now();

function cleanup() {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (now > entry.resetAt) store.delete(key);
  }
  // After expiring entries, if still over the cap, drop oldest insertion-order
  // entries until back under cap. Map iteration is insertion-ordered.
  while (store.size > MAX_STORE_SIZE) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    store.delete(oldest);
  }
  lastCleanup = now;
}

function maybeCleanup() {
  const now = Date.now();
  if (now - lastCleanup >= CLEANUP_INTERVAL_MS || store.size > MAX_STORE_SIZE) {
    cleanup();
  }
}

export interface RateLimitConfig {
  /** Max requests allowed in the window. */
  maxRequests: number;
  /** Window duration in seconds. */
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

/**
 * Check and consume a rate limit token for the given key.
 *
 * @param key Unique identifier (e.g., user ID, IP address)
 * @param config Rate limit configuration
 */
export function checkRateLimit(key: string, config: RateLimitConfig): RateLimitResult {
  if (config.windowSeconds <= 0 || config.maxRequests <= 0) {
    return { allowed: true, remaining: 0, resetAt: Date.now() };
  }

  maybeCleanup();

  const now = Date.now();
  const windowMs = config.windowSeconds * 1000;
  const entry = store.get(key);

  if (!entry || now > entry.resetAt) {
    const resetAt = now + windowMs;
    // Delete-then-set converts insertion-order eviction into LRU-on-write so an
    // attacker flooding distinct keys evicts THEIR oldest entries, not the
    // legitimate users who have been hitting their counter steadily.
    store.delete(key);
    store.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: config.maxRequests - 1, resetAt };
  }

  if (entry.count >= config.maxRequests) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }

  entry.count++;
  // Re-anchor at the tail of the iteration so this active entry is the LAST to
  // be evicted under flood pressure. Map preserves insertion order across
  // delete + set; the resetAt does NOT change.
  store.delete(key);
  store.set(key, entry);
  return { allowed: true, remaining: config.maxRequests - entry.count, resetAt: entry.resetAt };
}
