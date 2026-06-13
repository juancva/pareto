---
TITLE: Stress Testing
AI_CONTEXT: Load when planning or running load tests before a launch, after major schema changes, or ahead of traffic spikes.
DEPENDENCIES:
  - ./smoke-test-post-deploy.md
TECH: [global, supabase, nextjs]
---

# Stress Testing

Pareto approach to load testing. Enough to catch obvious bottlenecks before launch. Not enterprise-grade.

## When to run

- Pre-launch (before first production traffic)
- After significant schema changes (new indexes, new tables, changed queries)
- When expecting traffic spikes (marketing campaign, product launch, seasonal event)
- After changing auth flow or adding rate limiting

Never run stress or spike scenarios against production without explicit team authorization and read-only confirmation.

## Tool: k6

```bash
brew install k6   # macOS
# Other platforms: https://grafana.com/docs/k6/latest/set-up/install-k6/
```

## What to test

| Endpoint type | Priority |
|---|---|
| Auth (login) | Always |
| Core list (main feed/table) | Always |
| Core mutation (create/update) | Always |
| Webhook receiver | If applicable |
| Search | If applicable — often the slowest query |

## Three scenarios

### 1. Baseline (10 VUs, 1 minute)

Normal traffic. Run first to establish numbers.

```javascript
// apps/web/tests/load/baseline.js
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 10,
  duration: '1m',
  thresholds: {
    http_req_duration: ['p(95)<2000'],
    http_req_failed: ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

// Safety: abort if BASE_URL looks like production
const PROD_PATTERNS = ['.com', '.io', '.app', 'prod', 'live'];
if (PROD_PATTERNS.some(p => BASE_URL.includes(p)) && !__ENV.I_KNOW_THIS_IS_PRODUCTION) {
  throw new Error(
    `ABORT: BASE_URL (${BASE_URL}) looks like production. ` +
    'Set -e I_KNOW_THIS_IS_PRODUCTION=true to override.'
  );
}

const TEST_PREFIX = '[STRESS-TEST]';

export default function () {
  const loginRes = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({
    email: 'loadtest@example.com',
    password: 'testpassword',
  }), { headers: { 'Content-Type': 'application/json' } });

  check(loginRes, { 'login 200': (r) => r.status === 200 });

  const token = loginRes.json('access_token') || loginRes.json('token');
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  // Read-only (safe)
  const listRes = http.get(`${BASE_URL}/api/core-entity`, { headers });
  check(listRes, { 'list 200': (r) => r.status === 200 });

  // Mutation (creates data — clean up in teardown)
  const createRes = http.post(`${BASE_URL}/api/core-entity`, JSON.stringify({
    name: `${TEST_PREFIX} ${Date.now()}-${__VU}`,
  }), { headers });
  check(createRes, { 'create 200': (r) => r.status === 200 });

  if (createRes.status === 200) {
    const id = createRes.json('id') || createRes.json('data.id');
    if (id) http.del(`${BASE_URL}/api/core-entity/${id}`, { headers });
  }

  sleep(1);
}

export function teardown() {
  console.log(`\nCleanup orphaned test data:`);
  console.log(`  DELETE FROM core_entity WHERE name LIKE '${TEST_PREFIX}%';`);
}
```

### 2. Stress (50 VUs, 3 minutes)

Reveals connection pool limits and slow queries.

```javascript
export const options = {
  stages: [
    { duration: '30s', target: 50 },
    { duration: '2m',  target: 50 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<3000'],
    http_req_failed: ['rate<0.05'],
  },
};
```

### 3. Spike (100 concurrent, 30 seconds)

Sudden burst. Reveals rate limiting, connection exhaustion, crash behavior.

```javascript
export const options = {
  stages: [
    { duration: '5s',  target: 100 },
    { duration: '25s', target: 100 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<5000'],
    http_req_failed: ['rate<0.10'],
  },
};
```

## Running

```bash
# Baseline against local
k6 run --env BASE_URL=http://localhost:3000 apps/web/tests/load/baseline.js

# Against staging (triggers prod guard — override explicitly)
k6 run --env BASE_URL=https://staging.example.com \
  -e I_KNOW_THIS_IS_PRODUCTION=true apps/web/tests/load/baseline.js
```

## Red flags

| Metric | Threshold | Action |
|---|---|---|
| p95 response time | > 3s (baseline) / > 5s (stress) | Profile queries, check indexes |
| Error rate | > 1% (baseline) / > 5% (stress) | Check logs, connection limits |
| DB connections | > 80% of pool | Increase pool or optimize queries |
| Memory | Steady increase over time | Memory leak — check cleanup |

## Safety guards

### Resource isolation by platform

| Platform | Isolated from production? | Notes |
|---|---|---|
| Supabase local Docker | YES | Safe for all scenarios |
| Supabase remote (free/pro) | Partially | Limited connections; spike can affect other projects |
| Xano | NO by default | Shared DB; baseline (10 VUs max) only |
| Bubble | NO by default | Shared DB; baseline (10 VUs max) only |

**Before stress testing: verify resource isolation.** If dev shares resources with production, stress/spike scenarios are OFF LIMITS. Baseline only (5-10 VUs max), with explicit human authorization.

### Paid API and token consumption

| Service type | Stress test approach |
|---|---|
| AI/LLM (OpenRouter, Claude) | NEVER stress test live AI endpoints. Mock the response or skip. |
| Email (Resend, SendGrid) | Disable sending or use /dev/null transport |
| Stripe | Test mode keys only; respect rate limits |
| Storage (Supabase Storage, S3) | Skip file upload endpoints |

### Test data hygiene

All test records use `[STRESS-TEST]` prefix. Find orphans after a failed run:

```sql
-- Supabase
SELECT * FROM core_entity WHERE name LIKE '[STRESS-TEST]%';
DELETE FROM core_entity WHERE name LIKE '[STRESS-TEST]%';
```

### Supabase Edge Function cold starts

Send 1 warmup request per function before starting the test run to avoid cold start skewing p95.

## Results template

Document after every run:

```
Load Test Results
Date: YYYY-MM-DD
Scenario: baseline | stress | spike
Target: $BASE_URL
Duration: Xm

Key metrics:
- p95 latency: Xms (threshold: Xms) — PASS/FAIL
- Error rate: X% (threshold: X%) — PASS/FAIL
- Max DB connections: X / Y

Findings:
- ...

Action items:
- ...
```

## Rules

- Test against local or staging, never production (unless read-only endpoints with explicit authorization)
- Use dedicated test accounts, not real user data
- Clean up test data after every run
- Run baseline first, then stress/spike to find limits
- Document results after every run
- Never stress-test live paid AI, email, or SMS endpoints
