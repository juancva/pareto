# Stress Testing Basics

Pareto approach to load testing. Not enterprise-grade; enough to catch the obvious bottlenecks before launch.

## When to run

- Pre-launch (before first production traffic)
- After significant schema changes (new indexes, new tables, changed queries)
- When expecting traffic spikes (marketing campaign, product launch, seasonal event)
- After changing auth flow or adding rate limiting

## Tool: k6

Open source, script-based, runs locally. No infrastructure needed.

```bash
# Install (macOS)
brew install k6
# Other platforms: https://grafana.com/docs/k6/latest/set-up/install-k6/
```

## What to test

Focus on the endpoints that matter most:

| Endpoint type | Why | Priority |
|---|---|---|
| Auth (login) | Every user hits this | Always |
| Core list (main feed/table) | Most frequent query | Always |
| Core mutation (create/update) | Write path bottleneck | Always |
| Webhook receiver | External traffic, no control over rate | If applicable |
| Search | Often the slowest query | If applicable |

## Three scenarios

### 1. Baseline (10 VUs, 1 minute)

Normal traffic. Establishes performance baseline.

```javascript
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
const looksLikeProduction = PROD_PATTERNS.some(p => BASE_URL.includes(p));
if (looksLikeProduction && !__ENV.I_KNOW_THIS_IS_PRODUCTION) {
  throw new Error(
    `ABORT: BASE_URL (${BASE_URL}) looks like production. ` +
    'Run with -e I_KNOW_THIS_IS_PRODUCTION=true to override.'
  );
}

// Prefix for all test data (enables manual cleanup)
const TEST_PREFIX = '[STRESS-TEST]';

export default function () {
  // Auth
  const loginRes = http.post(`${BASE_URL}/auth/login`, JSON.stringify({
    email: 'loadtest@example.com',
    password: 'testpassword',
  }), { headers: { 'Content-Type': 'application/json' } });

  check(loginRes, { 'login 200': (r) => r.status === 200 });

  const token = loginRes.json('access_token') || loginRes.json('token');

  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  // Core list (read-only, safe)
  const listRes = http.get(`${BASE_URL}/api/core-entity`, { headers });
  check(listRes, { 'list 200': (r) => r.status === 200 });

  // Core mutation (creates data, needs cleanup)
  const createRes = http.post(`${BASE_URL}/api/core-entity`, JSON.stringify({
    name: `${TEST_PREFIX} ${Date.now()}-${__VU}`,
  }), { headers });
  check(createRes, { 'create 200': (r) => r.status === 200 });

  // Inline cleanup: delete test record immediately
  if (createRes.status === 200) {
    const id = createRes.json('id') || createRes.json('data.id');
    if (id) {
      http.del(`${BASE_URL}/api/core-entity/${id}`, { headers });
    }
  }

  sleep(1);
}

// Batch cleanup: runs once after ALL VUs finish (catches orphaned records)
// Adapt the cleanup endpoint to your project
export function teardown() {
  // Option 1: dedicated cleanup endpoint (if you have one)
  // http.del(`${BASE_URL}/api/test/cleanup?prefix=${TEST_PREFIX}`);

  // Option 2: manual cleanup reminder
  console.log(`\nCleanup: run this query to remove orphaned test data:`);
  console.log(`  DELETE FROM core_entity WHERE name LIKE '${TEST_PREFIX}%';`);
}
```

### 2. Stress (50 VUs, 3 minutes)

Moderate load. Reveals connection pool limits and slow queries.

```javascript
export const options = {
  stages: [
    { duration: '30s', target: 50 },  // ramp up
    { duration: '2m', target: 50 },   // sustain
    { duration: '30s', target: 0 },   // ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<3000'],
    http_req_failed: ['rate<0.05'],
  },
};
```

### 3. Spike (100 concurrent, 30 seconds)

Sudden burst. Reveals rate limiting, connection exhaustion, and crash behavior.

```javascript
export const options = {
  stages: [
    { duration: '5s', target: 100 },  // instant spike
    { duration: '25s', target: 100 }, // sustain spike
    { duration: '10s', target: 0 },   // recover
  ],
  thresholds: {
    http_req_duration: ['p(95)<5000'],
    http_req_failed: ['rate<0.10'],
  },
};
```

## Red flags

| Metric | Threshold | Action |
|---|---|---|
| p95 response time | > 3s (baseline), > 5s (stress) | Profile queries, check indexes |
| Error rate | > 1% (baseline), > 5% (stress) | Check logs, connection limits |
| DB connections | > 80% of pool | Increase pool size or optimize queries |
| Memory usage | Steady increase over time | Memory leak, check cleanup |
| CPU | > 90% sustained | Optimize hot paths or scale |

## Safety guards

Stress tests create real data, consume API quotas, and can trigger side effects. These guards prevent accidents.

### Production URL detection

The k6 template above includes a guard that throws if `BASE_URL` contains `.com`, `.io`, `.app`, `prod`, or `live`. Override with `-e I_KNOW_THIS_IS_PRODUCTION=true` only after confirming with the team.

The `/stress-test` skill also detects production URLs and blocks execution, requiring explicit `--allow-production` flag plus human confirmation.

### Identifiable test data

All test records use `[STRESS-TEST]` prefix. If cleanup fails (VU crash, interrupted test, DELETE timeout), find orphaned records with:

```sql
-- Supabase/Postgres
SELECT * FROM core_entity WHERE name LIKE '[STRESS-TEST]%';
DELETE FROM core_entity WHERE name LIKE '[STRESS-TEST]%';

-- Xano: use admin panel filter or API call
```

### Batch cleanup (teardown)

k6 provides a `teardown()` function that runs once after all VUs finish. The template includes it for cleanup reminders. For projects with a dedicated test cleanup endpoint, call it from teardown.

### Shared resource awareness (CRITICAL)

Many dev environments share backend resources with production. This is common in:

| Platform | Shared by default? | What's shared |
|---|---|---|
| Xano | YES (same workspace, same DB unless separate datasource) | Database, API quotas, function execution limits |
| Bubble | YES (dev and live share the same DB unless on dedicated plan) | Database, workflow units, API Connector calls |
| Supabase | NO (local Docker is isolated) | Nothing (safe for stress testing) |
| Third-party APIs (Stripe, SendGrid, AI) | DEPENDS (test vs live keys) | API quotas, billing |

**Rule: Before stress testing, verify resource isolation.** If dev shares resources with production:
- Stress/spike scenarios are OFF LIMITS (only baseline with 5-10 VUs max)
- Must get explicit human authorization
- Prefer read-only mode

The `/stress-test` skill checks for shared resources and warns before proceeding.

### Paid API and token consumption

Endpoints that call external paid services multiply cost during stress tests:

| Service type | Cost risk | Stress test approach |
|---|---|---|
| AI/LLM calls (OpenRouter, Claude, GPT) | $0.01-0.10 per call x 100 VUs = $1-10 per minute | NEVER stress test live AI endpoints. Mock the AI response (see below) |
| Email (SendGrid, Resend) | Per-email pricing + sender reputation damage | Disable email sending or use /dev/null transport |
| SMS/Push (Twilio, OneSignal) | Per-message pricing | Disable or mock |
| Payment processors (Stripe) | No cost in test mode, but test mode has rate limits | Use test mode keys, respect rate limits |
| Storage (S3, Supabase Storage) | Per-upload pricing + storage costs | Skip file upload endpoints in stress tests |
| Maps/Geocoding (Google Maps) | Per-request pricing | Mock or skip |

**AI endpoint testing without calling real models:**

Instead of calling the actual AI provider, mock the response at the API layer:
- Feature flag: `STRESS_TEST_MODE=true` makes AI endpoints return a cached/static response
- Or: test the endpoint routing, auth, and validation (everything except the AI call)
- Or: use a cheap model (haiku) with a very short prompt for minimal cost
- The `/stress-test` skill detects AI endpoints and defaults to skipping them with a note

### Side effects to watch for

| Side effect | Risk | Mitigation |
|---|---|---|
| Email/notification triggers | 100 VUs = 100 emails to real users | Use test account with notifications disabled, or test against staging with email service disconnected |
| Webhook chains | Cascading external calls (Stripe, SendGrid, Salesforce) | Test against staging with outbound webhooks disabled |
| Audit log growth | Thousands of audit records from test data | Include audit log cleanup in teardown, or filter by test account |
| API quota consumption | Supabase free tier: 500K requests/month. Xano: plan limits | Check provider dashboard quotas before running stress/spike |
| Rate limiter false negatives | Your own rate limiter blocks the test, looks like app failure | Allowlist the test account or IP, or temporarily raise limits for the test |
| Session table saturation | 100 VUs sharing one account = 100 concurrent sessions | Use a dedicated load test account, or test login separately from other endpoints |
| Bubble workflow units | Dev and live share the same pool on most plans | Check remaining units before testing; baseline only (10 VUs max) |
| Xano execution limits | Shared workspace = shared concurrent execution slots | Check plan limits; avoid spike scenario on shared workspaces |
| Xano branch collision | Multiple devs on same workspace; stress test locks execution slots | Coordinate with team; run during off-hours or on isolated datasource |
| Supabase Edge Function cold starts | First invocation after idle takes 1-3s; skews p95 under load | Send 1 warmup request per function before starting the test run |
| DB connection pool exhaustion (shared plans) | Supabase free/pro: limited connections; spike can starve other apps on same project | Check `supabase inspect db db-stats --local` before spike; prefer local Docker |

### Read-only mode

When you only need to measure read performance (no mutation risk, no cleanup needed):

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

export default function () {
  const loginRes = http.post(`${BASE_URL}/auth/login`, JSON.stringify({
    email: 'loadtest@example.com',
    password: 'testpassword',
  }), { headers: { 'Content-Type': 'application/json' } });

  const token = loginRes.json('access_token') || loginRes.json('token');
  const headers = { Authorization: `Bearer ${token}` };

  // Read-only: no POST/PUT/DELETE, no data created, no cleanup needed
  check(http.get(`${BASE_URL}/api/core-entity`, { headers }),
    { 'list 200': (r) => r.status === 200 });
  check(http.get(`${BASE_URL}/api/core-entity/1`, { headers }),
    { 'detail 200': (r) => r.status === 200 });

  sleep(1);
}
```

Use `/stress-test --read-only` to generate this variant. Recommended as the first test to run, before adding mutations.

## Running

```bash
# Baseline
k6 run --env BASE_URL=http://localhost:3000 stress-test.js

# Against staging (note: .com triggers the production guard; use -e I_KNOW_THIS_IS_PRODUCTION=true)
k6 run --env BASE_URL=https://staging.example.com -e I_KNOW_THIS_IS_PRODUCTION=true stress-test.js

# With custom scenario
k6 run --env BASE_URL=http://localhost:3000 -e SCENARIO=stress stress-test.js
```

## What this is NOT

- Not a replacement for APM/monitoring (use PostHog, Sentry, Grafana for that)
- Not distributed testing (single machine is enough for your scale)
- Not soak testing (hours-long endurance runs)
- Not chaos engineering (killing services, network partitions)
- Not CI-integrated by default (run manually pre-launch)

## Rules

- Always test against staging or local, never production (unless read-only endpoints)
- Use dedicated test accounts, not real user data
- Clean up test data after runs
- Run baseline first to establish numbers, then stress/spike to find limits
- Document results in a brief summary (date, scenario, key metrics, findings)
- See also: `global/pareto-testing.md` (what to prioritize testing)
- See also: `global/monitoring-health-checks.md` (ongoing monitoring after launch)
- Skill: `/stress-test` generates project-specific k6 scripts
