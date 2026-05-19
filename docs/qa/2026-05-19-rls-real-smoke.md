# RLS Real Multi-User Smoke (Integration)

Runbook for the end-to-end RLS test that exercises a real local Supabase with two
authenticated users. Owns BUG-004 (no e2e RLS coverage).

## What this verifies

End-to-end isolation across 4 RLS-protected tables, exercised with two real users
created via `auth.signUp` (not SQL fixtures, not mocks):

| Table | Assertion |
|---|---|
| `profiles` | User B cannot SELECT User A's row; User A can see their own |
| `notifications` | User B cannot SELECT notifications owned by User A |
| `audit_logs` | Non-admin users (A and B) cannot SELECT any audit_logs row |
| `legal_pages` | Authenticated reads return published rows only; unpublished hidden |
| `profiles` (UPDATE) | User B UPDATE on User A's row returns 0 rows and leaves data untouched (ADR-0072 silent-failure pattern) |

A regression in any of these policies trips the suite. The standard unit RLS tests
hit SQL fixtures and miss policy changes that only break end-to-end (PostgREST +
JWT round-trip).

## Pre-requisites

- Local Supabase running: `pnpm supabase:start`
- Squashed baseline applied (default after `pnpm supabase:start` on a fresh checkout)
- Local config has email confirmation off (default in `supabase/config.toml`); the
  test relies on `signUp` returning a session immediately

## Run

```bash
SUPABASE_INTEGRATION=1 pnpm --filter @pareto/web test:integration
```

Expected: 5 tests, ~5s, exit 0.

## Default behavior (without the env var)

`pnpm test` and `pnpm --filter @pareto/web test` scope to `tests/unit/` only and
do not run this suite. If the test is invoked directly without `SUPABASE_INTEGRATION=1`,
the `describe.skipIf(!RUN)` guard skips it cleanly (no failures, no Supabase call).

## Targeting staging / preview

Override the three env vars before running:

```bash
SUPABASE_INTEGRATION=1 \
SUPABASE_URL=https://<ref>.supabase.co \
SUPABASE_PUBLISHABLE_KEY=<anon-key> \
SUPABASE_SERVICE_ROLE_KEY=<service-role-key> \
pnpm --filter @pareto/web test:integration
```

WARNING: the suite creates two real users and inserts fixture rows into
`notifications`, `audit_logs`, and `legal_pages`. Cleanup runs in `afterAll` via
service-role, but a crashed run leaves orphan rows. Never run against production
without confirming the target ref.

## When to update this test

Add a new case (or a new file under `tests/integration/rls/`) whenever:

- A new user-scoped table is added with RLS (mirror the notifications/profiles
  pattern: insert via service-role, read via user A and user B)
- An RLS policy on one of the 4 tracked tables changes its scope (own/org/admin)
- A new role tier ships (e.g., org_admin reads). Cover the new tier explicitly

## Why this exists

Per BUG-004: a regression in an RLS policy was shipping green because the unit
test layer used SQL fixtures and never round-tripped through PostgREST with a
user JWT. This suite closes the gap. ADR-0072 documents the canonical RLS
silent-failure pattern that case #5 (cross-user UPDATE) validates.

## Related

- Test file: `apps/web/tests/integration/rls/multi-user-rls.integration.test.ts`
- Sister pattern (reference): `packages/storage/src/_internal/edge-functions.integration.test.ts`
- ADRs: 0072 (RLS silent failures), 0011 (RLS pragmatic)
- Standards: `agent-os/standards/supabase/rls-pragmatic.md`,
  `agent-os/standards/supabase/rls-silent-failures.md`
