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

## Auth Endpoint Rate Limiting (MANDATORY)

Auth endpoints (`/auth/login`, `/auth/sign-up`, `/auth/forgot-password`) MUST have
explicit rate limits applied. Brute-force attacks against auth endpoints are the most
common vector for credential stuffing.

Minimum required limits for auth routes:

| Route | Limit | Window |
|-------|-------|--------|
| POST /auth/login | 5 attempts | 15 minutes (per IP + per email) |
| POST /auth/sign-up | 3 attempts | 1 hour (per IP) |
| POST /auth/forgot-password | 3 attempts | 1 hour (per email) |

For Edge Functions handling auth, use `@upstash/ratelimit` for distributed limiting
across serverless instances (in-memory Map resets per cold start and is insufficient
for auth endpoints in production):

```ts
// supabase/functions/auth-action/index.ts
import { Ratelimit } from "npm:@upstash/ratelimit@1";
import { Redis } from "npm:@upstash/redis@1";

const ratelimit = new Ratelimit({
  redis: Redis.fromEnv(),
  limiter: Ratelimit.slidingWindow(5, "15 m"),
  analytics: true,
});

// In the handler:
const identifier = `auth:login:${clientIp}`;
const { success, limit, remaining, reset } = await ratelimit.limit(identifier);
if (!success) {
  return new Response(
    JSON.stringify({ error: "Too many attempts. Try again later." }),
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.ceil((reset - Date.now()) / 1000)),
        "Content-Type": "application/json",
      },
    }
  );
}
```

Source: synthesis.md CP-05 (build-new reverse engineering, 2026-05-23).

## Rules

- Always return `Retry-After` header with 429 responses
- Rate limit by user ID (authenticated) or IP (anonymous)
- Log rate limit hits to `system_logs` table
- Never rate limit webhook endpoints (Stripe retries on failure)
- Auth endpoints (login, signup, forgot-password) MUST have rate limits in production.
- Use `@upstash/ratelimit` for auth Edge Functions. In-memory Map is insufficient for auth routes.
- See also: `global/ci-security-scanning` for scanning these endpoints in CI.
