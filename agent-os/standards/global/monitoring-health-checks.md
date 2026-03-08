# Monitoring & Health Checks

Know when something breaks before your users tell you.

## Health Check Endpoint

```ts
// /api/health or Edge Function: health-check
export async function GET() {
  const checks = {
    database: await checkDatabase(),
    auth: await checkAuth(),
    timestamp: new Date().toISOString(),
  };

  const allHealthy = Object.values(checks).every(
    (v) => v === true || typeof v === 'string'
  );

  return Response.json(checks, {
    status: allHealthy ? 200 : 503,
  });
}

async function checkDatabase(): Promise<boolean> {
  try {
    await supabase.rpc('health_check'); // Simple SELECT 1 function
    return true;
  } catch {
    return false;
  }
}
```

## 3 Key Metrics + What Else Matters

| Metric | Tool | Alert when |
|--------|------|------------|
| **Uptime** | UptimeRobot / Checkly (free tier) | Down > 1 minute |
| **Error rate** | PostHog / Sentry | > 1% of requests |
| **Response time (p95)** | Vercel Analytics | > 3 seconds |
| Core Web Vitals | web-vitals + analytics | LCP > 2.5s, CLS > 0.1 |
| DB connections | Supabase Dashboard | > 80% pool utilization |
| Edge Function errors | Supabase Dashboard | Any 500 errors |

## Alert Strategy

```
Critical (wake me up):
  - Health check fails 3 consecutive times
  - Payment webhook errors
  - Auth service down

Warning (check in the morning):
  - Error rate > 1%
  - p95 response time > 3s
  - DB connections > 80%

Info (weekly review):
  - Core Web Vitals trends
  - Feature flag usage
  - User signup rates
```

## Rules

- Every app needs at least ONE health check endpoint (DB connectivity)
- Use free monitoring tools first (UptimeRobot, Vercel Analytics, PostHog free tier)
- Monitor the 3 things that matter most: **uptime, error rate, response time**
- Set alerts for critical paths (payments, auth) — everything else can wait
- Don't over-monitor — 5 key metrics > 50 metrics nobody looks at
- Review metrics weekly, not hourly (unless something is broken)
