/**
 * Simple in-memory rate limiter for Deno Edge Functions.
 *
 * Uses a sliding window counter per key. Suitable for single-instance
 * Edge Functions. For distributed rate limiting, use a Redis-backed solution.
 *
 * Note: Edge Function instances are ephemeral. The in-memory store resets
 * on cold starts, which is acceptable for abuse prevention (not billing).
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

/** Clean expired entries periodically to prevent memory leaks. */
const CLEANUP_INTERVAL_MS = 60_000;
/** Hard cap so a flood of distinct keys cannot inflate memory between cleanups.
 *  Mirror of `apps/web/lib/security/rate-limit.ts` (ADR-0080 two-adapters policy). */
const MAX_STORE_SIZE = 10_000;
let lastCleanup = Date.now();

function cleanup() {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (now > entry.resetAt) store.delete(key);
  }
  // After expiring entries, if still over the cap, drop oldest insertion-order
  // entries until back under cap. LRU-on-write rationale lives at the call
  // site in checkRateLimit.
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
 * Extract the client IP from a Deno Request, preferring headers that the
 * platform proxy sets and clients cannot inject.
 *
 * Trust order:
 *   1. cf-connecting-ip   (Cloudflare-set, never client-supplied)
 *   2. x-real-ip          (canonical proxy header set by the closest trusted hop)
 *   3. x-forwarded-for    (rightmost segment = appended by the closest trusted
 *                          proxy; the leftmost segment is a client-controlled
 *                          prefix when proxies append rather than overwrite)
 *
 * Returns null when none are present. The caller MUST fail closed (reject the
 * request) rather than coalescing all anonymous callers into a single shared
 * bucket, which lets attackers strip headers to ride that bucket and DoS legit
 * users behind the same fallback.
 */
export function extractClientIp(req: Request): string | null {
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;

  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;

  const xff = req.headers.get("x-forwarded-for");
  if (!xff) return null;
  const segments = xff.split(",").map((s) => s.trim()).filter(Boolean);
  return segments.length > 0 ? segments[segments.length - 1] : null;
}

/**
 * Build a rate limit key from the trusted client IP plus an optional endpoint.
 * Returns null when no trusted IP signal is present (caller must fail closed).
 */
export function rateLimitKeyFromRequest(req: Request, endpoint?: string): string | null {
  const ip = extractClientIp(req);
  if (!ip) return null;
  return endpoint ? `${ip}:${endpoint}` : ip;
}

/**
 * Check and consume a rate limit token for the given key.
 *
 * @param key Unique identifier (e.g., IP address, user ID, `${ip}:${endpoint}`)
 * @param config Rate limit configuration
 * @returns Whether the request is allowed and remaining quota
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
    // Delete-then-set: re-anchor at the tail of insertion order so an attacker
    // flooding distinct keys evicts THEIR oldest entries, not the active legit
    // users (LRU-on-write).
    store.delete(key);
    store.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: config.maxRequests - 1, resetAt };
  }

  if (entry.count >= config.maxRequests) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }

  entry.count++;
  // Re-anchor active entry at the tail; resetAt and count are unchanged.
  store.delete(key);
  store.set(key, entry);
  return { allowed: true, remaining: config.maxRequests - entry.count, resetAt: entry.resetAt };
}

/** Rate limit response headers (include in all responses for client visibility). */
export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
  };
}
