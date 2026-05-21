---
TITLE: OAuth Callback E2E Spec (BUG-005, deferred)
AI_CONTEXT: Load when wiring the OAuth callback E2E test or revisiting BUG-005. Defines the test plan, fixture options, and the gating decision that blocks execution today.
DEPENDENCIES:
  - ../decisions/0021-qa-tool-hierarchy.md
  - ../product/app-snapshot.md
TECH: [supabase, nextjs, testing]
---

# OAuth Callback E2E Spec

Spec-only deliverable for BUG-005. The agent-browser CLI is installed and reachable;
the blocker for an executable test is the OAuth fixture (see "Fixture strategy"
below). This document fully describes the test plan so the executable piece can
land in one focused follow-up once the fixture decision is made.

## Scope

End-to-end smoke for `apps/web/app/(auth)/callback/route.ts`:

```ts
GET /callback?code=<pkce>&next=<path>
  -> if !code            : redirect /error?reason=invalid-params
  -> exchangeCodeForSession(code) ok : redirect <next> (default /portal/dashboard)
  -> exchangeCodeForSession(code) err: redirect /error?reason=oauth-failed
```

Unit coverage exists for redirect-validation (`validateRedirectUrl`) and for the
handler's surface. The gap is the real-browser round trip: cookies set on the
response, downstream session reachable, `next` redirect chain ends where expected.

## Test cases (3, in priority order)

### Case 1: missing code (negative, P1, ~30s wire-up)

```
1. agent-browser open http://127.0.0.1:3000/callback
2. agent-browser wait --load networkidle
3. agent-browser eval "location.pathname + location.search"
   expect: /error?reason=invalid-params
```

No fixture required. Covers branch 1 of the handler. Catches regressions where the
`code` guard is removed or the redirect target changes. Cheapest meaningful test.

### Case 2: invalid code (negative, P1, ~30s wire-up after Case 1)

```
1. agent-browser open http://127.0.0.1:3000/callback?code=not-a-real-pkce-code
2. agent-browser wait --load networkidle
3. agent-browser eval "location.pathname + location.search"
   expect: /error?reason=oauth-failed
```

Covers branch 3 of the handler. Real Supabase rejects the fake PKCE code; the
handler maps the error and redirects. No fixture required beyond local Supabase
running.

### Case 3: valid OAuth round trip (positive, P0, BLOCKED on fixture)

```
1. Bootstrap an OAuth session (see "Fixture strategy")
2. agent-browser --state ./fixtures/oauth-session.json open http://127.0.0.1:3000/callback?code=<valid-pkce>&next=/portal/dashboard
3. agent-browser wait --load networkidle
4. agent-browser eval "location.pathname"
   expect: /portal/dashboard
5. agent-browser eval "document.cookie.includes('sb-')"
   expect: true
```

Covers branch 2 of the handler. This is the case BUG-005 was filed for and it
requires a real PKCE code paired with a real session, which is the blocker.

## Fixture strategy (the gate on Case 3)

Three options, each with a real cost. None is acceptable today; recording them
here so the next pass starts from a decision, not a discovery.

| Option | What it is | Cost | Trade-off |
|---|---|---|---|
| A1 real Google OAuth | Dedicated `pareto-e2e@example.com` test account; OAuth flow runs against real Google | Lowest code cost (~1h); high ops cost (account, 2FA, CI secrets) | Flaky in CI (Google rate-limits headless logins; reCAPTCHA); credentials policy: NO real keys in repo, so secret must live in CI vault + local override |
| A2 Supabase test-mode JWT | Configure local Supabase to accept a self-signed test JWT via `auth.signInWithIdToken`; bypasses the Google round trip but exercises the same `exchangeCodeForSession` path | ~2-4h: GoTrue config (`additional_redirect_urls`, signing key), local key management, fixture helper | Most accurate fixture; works offline; requires changes to `supabase/config.toml` and a one-time key generation step |
| A3 service-role cookie injection | Create a user via service-role, sign in to get a real session, write `sb-*` cookies to an agent-browser state file, then navigate directly to `/portal/dashboard` | ~1h | Does NOT exercise the callback handler at all; only proves "if a session cookie is set, dashboard renders". Not really an E2E of BUG-005. Useful as a separate dashboard smoke. |

**Recommendation:** A2 (Supabase test-mode JWT). Highest fidelity, no external
dependency, no credentials in repo. Defer until someone budgets the 2-4h.

## Run gate

```bash
E2E=1 pnpm --filter @pareto/web test:e2e
```

- Default `pnpm test` and `pnpm test:critical` MUST skip this suite (no Supabase or
  dev-server prerequisite).
- The test file MUST gate at module load on `process.env.E2E === "1"` (vitest
  `test.skipIf` is fine).
- Pre-req for any case: `pnpm supabase:start` + `pnpm dev` on port 3000.

## Cleanup between runs

ADR-0095 dictates the squashed-baseline reset path. The integration RLS suite
(`apps/web/tests/integration/rls/multi-user-rls.integration.test.ts`) creates
users per run with a `RUN_ID` suffix and skips cleanup; the same convention
applies here. Reset the local DB via `pnpm supabase:reset` between test
campaigns, not between cases.

## File layout (when implemented)

```
apps/web/tests/e2e/
  README.md                              <- how to run
  auth/
    oauth-callback.spec.ts               <- the suite
    fixtures/
      oauth-session.json                 <- gitignored, generated per-developer
```

`package.json`:

```json
{
  "scripts": {
    "test:e2e": "E2E=1 vitest run tests/e2e/"
  }
}
```

## Verification before claiming done (when executing)

- Run the suite fresh: `E2E=1 pnpm --filter @pareto/web test:e2e`
- Cite the exit code and the line in the vitest summary that names the suite
- For Case 3: cite the `sb-*` cookie name observed in the agent-browser state file
- Read the handler one more time and confirm every branch in the route file maps
  to at least one test case

## Why Path A (spec-only) today

The original handoff (`~/.claude/plans/handoff-bug-005-oauth-e2e.md`) gated the
deliverable on a 2h sizing budget. The agent-browser wire-up is < 30 min, but
Case 3 (the only case that closes the BUG-005 spirit) needs a fixture that costs
2-4h to set up cleanly. Shipping Cases 1 and 2 alone leaves the documented gap
in place ("PKCE exchange not exercised") and risks marking BUG-005 closed when
the real branch is still uncovered.

The honest deliverable is this spec + an amendment to ADR-0021 noting that
agent-browser is wired-ready and the remaining gap is a fixture decision, not a
tool decision.

## Related

- Handler: `apps/web/app/(auth)/callback/route.ts`
- Unit coverage: `apps/web/tests/unit/auth/`
- Integration pattern reference: `apps/web/tests/integration/rls/multi-user-rls.integration.test.ts`
- ADR: `docs/decisions/0021-qa-tool-hierarchy.md` (see Amendments section)
- App health row: `docs/product/app-snapshot.md` BUG-005
