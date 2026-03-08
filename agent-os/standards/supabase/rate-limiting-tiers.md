# Rate Limiting Tiers

Progressive rate limiting: start simple, upgrade as traffic grows.
Always return `Retry-After` header on 429.

## Tier Decision

| Stage | Solution | When |
|-------|----------|------|
| MVP / low traffic | In-memory Map + sliding window | Single instance, < 1K users |
| Production | Upstash Redis + sliding window | Multi-instance, distributed |
| Alternative | Database `rate_limits` table | No Redis available |

## In-Memory Pattern (MVP)

```ts
const rateLimits = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateLimits.get(key);

  if (!entry || now > entry.resetAt) {
    rateLimits.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  if (entry.count >= maxRequests) return false;
  entry.count++;
  return true;
}
```

Known limitations: resets on cold start, per-instance only.

## Suggested Limits

| Endpoint type | Limit | Window |
|--------------|-------|--------|
| Auth (login, signup) | 5 attempts | 15 minutes |
| Password reset | 3 attempts | 1 hour |
| API writes (create, update) | 30 requests | 1 minute |
| API reads | 100 requests | 1 minute |
| Webhooks | No limit | (rate limited by provider) |

## Rules

- Always return `Retry-After` header with 429 responses
- Rate limit by user ID (authenticated) or IP (anonymous)
- Log rate limit hits to `system_logs` table
- Never rate limit webhook endpoints (Stripe retries on failure)
