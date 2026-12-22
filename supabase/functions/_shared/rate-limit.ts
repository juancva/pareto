interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

const CLEANUP_INTERVAL_MS = 60_000;
const MAX_STORE_SIZE = 10_000;
let lastCleanup = Date.now();

function cleanup() {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (now > entry.resetAt) store.delete(key);
  }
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
  maxRequests: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export function rateLimitKeyFromRequest(req: Request, endpoint?: string): string | null {
  const ip = req.headers.get("cf-connecting-ip")?.trim();
  if (!ip) return null;
  return endpoint ? `${ip}:${endpoint}` : ip;
}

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
    store.delete(key);
    store.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: config.maxRequests - 1, resetAt };
  }

  if (entry.count >= config.maxRequests) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }

  entry.count++;
  store.delete(key);
  store.set(key, entry);
  return { allowed: true, remaining: config.maxRequests - entry.count, resetAt: entry.resetAt };
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
  };
}
