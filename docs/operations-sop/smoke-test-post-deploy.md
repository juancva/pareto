---
TITLE: Smoke Test Post-Deploy
AI_CONTEXT: Load after any deploy (local build or remote) to run the minimum sanity checks. Not a substitute for full tests.
DEPENDENCIES:
  - ./pre-launch-checklist.md
TECH: [global, nextjs, supabase]
---

# Smoke Test Post-Deploy

3-5 critical path checks that confirm "the app works" after building or deploying. Quick sanity only — not comprehensive testing.

## When to run

- **Post-build (local):** after completing a feature, before committing. Confirms nothing is obviously broken.
- **Post-deploy (staging/production):** after `vercel --prod` or a Vercel preview deploy completes. Confirms the deploy succeeded.

If a smoke test fails post-deploy, investigate immediately. Do not proceed with shipping.

## Setup: resolve variables first

```bash
export BASE_URL="http://localhost:3000"          # or your staging/prod URL
export SMOKE_EMAIL="loadtest@example.com"        # test account, NOT a real user
export SMOKE_PASSWORD="testpassword"
# TOKEN and SESSION_COOKIE obtained in check #2 below
```

⚠️ Never use production user credentials in smoke scripts. Use a dedicated test account.

## Universal checks (every stack, every deploy)

### Check 1: health endpoint responds

```bash
HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api/health")
echo "Health: $HTTP_STATUS"
# Expected: 200
```

### Check 2: auth flow works

```bash
# Next.js + Supabase — call Supabase Auth directly
AUTH_RESPONSE=$(curl -s -X POST \
  "${NEXT_PUBLIC_SUPABASE_URL}/auth/v1/token?grant_type=password" \
  -H "apikey: ${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$SMOKE_EMAIL\",\"password\":\"$SMOKE_PASSWORD\"}")

TOKEN=$(echo "$AUTH_RESPONSE" | jq -r '.access_token')
echo "Auth token obtained: $([ -n "$TOKEN" ] && echo YES || echo NO)"
# Expected: YES
```

### Check 3: core list endpoint returns data

```bash
LIST_STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
  "$BASE_URL/api/core-entity" \
  -H "Authorization: Bearer $TOKEN")
echo "Core list: $LIST_STATUS"
# Expected: 200
```

## Stack-specific checks

### Next.js + Supabase (checks 4-5)

```bash
# 4. SSR page renders (not an error page)
SSR_HITS=$(curl -s "$BASE_URL/portal/dashboard" \
  -H "Cookie: sb-access-token=$TOKEN" | grep -c "data-")
echo "SSR render: $SSR_HITS data attributes"
# Expected: > 0

# 5. API route responds
API_STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
  -X POST "$BASE_URL/api/health" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"test":true}')
echo "API route: $API_STATUS"
# Expected: 200 or 404 (route may not exist — adjust to a real route)
```

## Response time check

Flag any response over 3s on remote deployments:

```bash
RESPONSE_TIME=$(curl -s -o /dev/null -w "%{time_total}" "$BASE_URL")
if (( $(echo "$RESPONSE_TIME > 3.0" | bc -l) )); then
  echo "⚠️ SLOW: ${RESPONSE_TIME}s (threshold: 3s)"
fi
```

## Report format

Fill in after each run and paste into the deploy thread:

```
Smoke Test Report
Target: $BASE_URL  (local | staging | production)
Date: YYYY-MM-DD HH:MM UTC

1. Health endpoint     PASS (200, 0.2s)
2. Auth flow           PASS (200, 0.8s)
3. Core list           PASS (200, 1.1s)
4. SSR render          PASS (4 data attrs, 0.5s)
5. API route           PASS (200, 0.3s)

Result: 5/5 PASS
```

## Rules

- Smoke tests are NOT substitutes for unit, integration, or E2E tests (mechanism: `project-standards` skill, `testing-strategy`)
- Keep total run time under 30 seconds
- Use test/staging credentials — never production user accounts in scripts
- Clean up any test data created during smoke (delete test records)
- If any check fails post-deploy: halt shipping, investigate before proceeding
