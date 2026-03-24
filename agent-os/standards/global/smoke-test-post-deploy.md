# Smoke Test Post-Deploy

3-5 critical path checks that validate "the app works" after building or deploying. Not comprehensive testing; just a quick sanity check that nothing is fundamentally broken.

## When to run

- **Post-build (local):** After completing implementation (AI Build Loop step 2), before full review. Quick sanity: "did I break anything obvious?"
- **Post-deploy (remote):** After deploying to staging or production. Validates the deploy succeeded and critical paths work.

## Universal checks (all stacks)

Every smoke test includes these 3 checks minimum:

```bash
# 1. Health/home responds
curl -s -o /dev/null -w "%{http_code}" $BASE_URL
# Expected: 200

# 2. Auth flow works (adapt endpoint per stack)
# Next.js/Vite + Supabase: POST to Supabase Auth API (supabase.auth.signInWithPassword)
# Xano: POST to /auth/login endpoint
# The /smoke-test skill auto-detects the correct auth endpoint
curl -s -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"$SMOKE_TEST_EMAIL","password":"$SMOKE_TEST_PASSWORD"}' \
  -w "\n%{http_code}"
# Expected: 200 + token in response

# 3. Core list endpoint returns data
curl -s "$BASE_URL/api/core-entity" \
  -H "Authorization: Bearer $TOKEN" \
  -w "\n%{http_code}"
# Expected: 200 + non-empty array
```

## Stack-specific checks

### Next.js + Supabase

```bash
# 4. SSR page renders (not a client error page)
curl -s "$BASE_URL/dashboard" -H "Cookie: $SESSION_COOKIE" | grep -c "data-"
# Expected: > 0 (page has data attributes, not error page)

# 5. Server action / API route responds
curl -s -X POST "$BASE_URL/api/core-action" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"test": true}' \
  -w "\n%{http_code}"
# Expected: 200
```

### React + Vite + Supabase

```bash
# 4. SPA shell loads (index.html with app root)
curl -s "$BASE_URL" | grep -c "id=\"root\""
# Expected: 1

# 5. API proxy responds
curl -s "$BASE_URL/api/health" -w "\n%{http_code}"
# Expected: 200
```

### Xano

```bash
# 4. Core mutation endpoint works
curl -s -X POST "$BASE_URL/api:v1/core-entity" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"field":"smoke-test-value"}' \
  -w "\n%{http_code}"
# Expected: 200
# Cleanup: delete the test record

# 5. Webhook endpoint accepts payload
curl -s -X POST "$BASE_URL/api:v1/webhook/test" \
  -H "Content-Type: application/json" \
  -d '{"event":"test"}' \
  -w "\n%{http_code}"
# Expected: 200
```

### Flutter

```bash
# 4. App launches without crash (web build)
curl -s "$BASE_URL" | grep -c "flutter"
# Expected: > 0

# 5. Core screen API responds
curl -s "$BASE_URL/api/core-screen-data" \
  -H "Authorization: Bearer $TOKEN" \
  -w "\n%{http_code}"
# Expected: 200
```

## Response time threshold

For remote checks, flag any response > 3 seconds:

```bash
RESPONSE_TIME=$(curl -s -o /dev/null -w "%{time_total}" "$BASE_URL")
if (( $(echo "$RESPONSE_TIME > 3.0" | bc -l) )); then
  echo "SLOW: ${RESPONSE_TIME}s (threshold: 3s)"
fi
```

## Report format

```
Smoke Test Report (local|remote)
Target: $BASE_URL
Date: YYYY-MM-DD HH:MM UTC

1. Health endpoint     PASS (200, 0.2s)
2. Auth flow           PASS (200, 0.8s)
3. Core list           PASS (200, 1.1s)
4. Stack-specific #1   PASS (200, 0.3s)
5. Stack-specific #2   FAIL (500, 2.1s) -- ERROR: Internal Server Error

Result: 4/5 PASS, 1 FAIL
```

## Variable resolution

The `/smoke-test` skill resolves these variables automatically:
- `$BASE_URL`: from `.env` (`NEXT_PUBLIC_SITE_URL`, `VITE_API_URL`) or CLAUDE.md
- `$SMOKE_TEST_EMAIL` / `$SMOKE_TEST_PASSWORD`: from `.env` or `docs/qa/` test data
- `$TOKEN`: obtained from auth check #2 response
- `$SESSION_COOKIE`: obtained from auth check #2 Set-Cookie header

When running manually (without the skill), set these as shell variables first.

## Rules

- Smoke tests are NOT substitutes for unit, integration, or E2E tests
- Keep smoke tests fast (< 30 seconds total for all checks)
- Use test/staging credentials, never production user credentials in scripts
- Clean up any test data created during smoke (delete test records)
- If a smoke test fails post-deploy, investigate immediately (do not proceed with shipping)
- See also: `global/pareto-testing.md` (P0/P1/P2 tiers)
- See also: `global/monitoring-health-checks.md` (permanent health endpoints)
- Skill: `/smoke-test` automates these checks
