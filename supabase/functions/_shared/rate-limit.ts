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
let lastCleanup = Date.now();

function cleanup() {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;
  for (const [key, entry] of store) {
    if (now > entry.resetAt) store.delete(key);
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
 * Extract a rate limit key from a Deno Request.
 * Uses X-Forwarded-For (set by Supabase edge proxy), falls back to "unknown".
 */
export function rateLimitKeyFromRequest(req: Request, endpoint?: string): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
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

  cleanup();

  const now = Date.now();
  const windowMs = config.windowSeconds * 1000;
  const entry = store.get(key);

  if (!entry || now > entry.resetAt) {
    const resetAt = now + windowMs;
    store.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: config.maxRequests - 1, resetAt };
  }

  if (entry.count >= config.maxRequests) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }

  entry.count++;
  return { allowed: true, remaining: config.maxRequests - entry.count, resetAt: entry.resetAt };
}

/** Rate limit response headers (include in all responses for client visibility). */
export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
  };
}
