# P0 Migration Independent Audit (2026-05-05)

Reviewer: independent security audit (no prior context trusted) | Branch: dev
Migration audited: `supabase/migrations/20260504015505_security_p0_revoke_authenticated_grants.sql`
Closes: P0-1 and P0-2 from `2026-05-03-security-baseline.md`

## Verdict: APPROVED

Defense-in-depth correctly implemented. Two independent layers (GRANT revoke + function-body role gate) both verified working. Pattern matches the canonical `check_and_record_webhook_event:319-323` byte-for-byte. All hardening from Wave 3 (SECURITY DEFINER, search_path = pg_temp, pg_catalog, public) re-stated, not just relied on prior ALTER. Zero callers other than `supabase/functions/send-push/index.ts` (service-role client). Test suite green (478/478).

## Per-validation-step results

| # | Step | Result | Evidence |
|---|------|--------|----------|
| 1 | Defense layers (GRANT + function-body) | PASS | GRANT layer: `20260504015505...sql:79-82`, `:127-130`. Body layer: `:49-53`, `:105-109`. |
| 2 | Pattern fidelity vs `check_and_record_webhook_event` | PASS | Identical character-for-character. NOT NULL guard, `current_setting('role', true)` with second arg, role list `('service_role', 'supabase_admin', 'postgres', 'none')`, ERRCODE 42501, message `'service_role required'`. |
| 3 | Hardening preservation | PASS | `:41` SECURITY DEFINER, `:42` SET search_path = pg_temp, pg_catalog, public; idem `:97`, `:98`. CREATE OR REPLACE re-declares both. |
| 4 | Caller blast radius | PASS | grep produces only 2 callers: `supabase/functions/send-push/index.ts:177` (bulk_insert) and `:323` (delete_stale). Both via `serviceClient` (service_role). `packages/types/src/database.types.ts:634, 672` is type generation, not caller. |
| 5 | Idempotency / order-independence | PASS | CREATE OR REPLACE, REVOKE ALL, GRANT EXECUTE all idempotent. Timestamp `20260504015505` > all Wave 3 migrations. No later migration re-introduces GRANTs. |
| 6 | Rollback section | PASS | Lines `:140-199`. Atomic (BEGIN/COMMIT). Faithful to immediate prior state: restores authenticated for bulk_insert (anon already revoked by 20260412211135), restores anon+authenticated for delete_stale (matching original state). |
| 7 | SQL safety smell test | PASS | No dynamic SQL. SET LOCAL role bypass impossible (Postgres requires session membership in target role). `\df+` body leak is informational; no secrets in body. |
| 8 | Local apply + psql audit + exploit test | PASS | Executed. See "Execution evidence" below. |
| 9 | Test suite parity | PASS | web 379 + mobile 51 + hooks 48 = 478/478 green. send-push path (service-role client) functional. |

## Execution evidence

### ACL audit (post `pnpm supabase:reset`)

```sql
SELECT proname, proacl::text
FROM pg_proc
WHERE proname IN ('bulk_insert_notifications', 'delete_stale_push_tokens')
ORDER BY proname;
```

```
proname                    | proacl
---------------------------+-----------------------------------------------
bulk_insert_notifications  | {postgres=X/postgres,service_role=X/postgres}
delete_stale_push_tokens   | {postgres=X/postgres,service_role=X/postgres}
```

Owner (`postgres`) and `service_role` only. Zero `authenticated`, zero `anon`. Matches the expected post-revoke state exactly.

### GRANT layer exploit tests

```sql
SET LOCAL role = 'authenticated';
SELECT bulk_insert_notifications(...);
-- ERROR: permission denied for function bulk_insert_notifications

SET LOCAL role = 'authenticated';
SELECT delete_stale_push_tokens(...);
-- ERROR: permission denied for function delete_stale_push_tokens

SET LOCAL role = 'anon';
SELECT delete_stale_push_tokens(...);
-- ERROR: permission denied for function delete_stale_push_tokens
```

The GRANT layer fires before the body, blocking direct devtools calls.

### Body-gate-only test (GRANT temporarily restored)

To prove the body gate works independently of the GRANT layer, we temporarily restored EXECUTE to `authenticated`, simulating a future migration accidentally re-granting access:

```sql
BEGIN;
GRANT EXECUTE ON FUNCTION public.bulk_insert_notifications(jsonb) TO authenticated;
SET LOCAL role = 'authenticated';
SELECT bulk_insert_notifications(...);
-- ERROR: service_role required
-- CONTEXT: PL/pgSQL function bulk_insert_notifications(jsonb) line 9 at RAISE
ROLLBACK;
```

The body gate raises `service_role required` (ERRCODE 42501) from line 9 of the PLPGSQL. Defense-in-depth confirmed: even if a future migration accidentally re-introduces a GRANT, the body gate continues to block.

### Test suite

```
web   (Vitest): 379 passed / 31 files
mobile (Jest):   51 passed / 10 suites
hooks (Vitest):  48 passed / 6 files
TOTAL:          478 / 478 GREEN
```

The send-push Edge Function path (service-role client) remains functional. No caller regression.

## Comparison vs canonical pattern

Canonical (`20260412172855_legal_pages_default_content.sql:319-323`, function `check_and_record_webhook_event`):

```sql
IF current_setting('role', true) IS NOT NULL
   AND current_setting('role', true) NOT IN ('service_role', 'supabase_admin', 'postgres', 'none') THEN
  RAISE EXCEPTION 'service_role required'
    USING ERRCODE = '42501';
END IF;
```

New migration (`20260504015505...sql:49-53` and `:105-109`): identical.

Drift: zero.

## Strengths confirmed

1. Defense-in-depth real, not cosmetic. Either layer alone bounces the attack; the second layer is insurance against future regressions.
2. `ALTER FUNCTION ... OWNER TO postgres` (lines 77, 125) explicit. SECURITY DEFINER runs as `postgres`, deterministic.
3. Atomic migration (single BEGIN/COMMIT). Partial application impossible.
4. `COMMENT ON FUNCTION` updated (lines 84-88, 132-136) to document both layers for future readers.
5. File header (lines 1-30) documents threat model with cross-refs to the security baseline doc and applicable standards. No git archaeology needed for future audits.
6. Rollback faithful to immediate prior state, not generic. Restores `authenticated` only for bulk_insert (anon was already revoked previously). Detail-correct.
7. `SET search_path = pg_temp, pg_catalog, public` with `pg_temp` first. Wave 3 hardening preserved.

## Findings

| Severity | Location | Problem | Suggested fix |
|----------|----------|---------|---------------|
| nice-to-have | `:140-199` rollback block | Rollback restores function bodies and GRANTs but does not restore the original `COMMENT ON FUNCTION` text ("Internal: called by send-push Edge Function only" from `20260412172855:307` and `:573`). Post-rollback, the new comment ("blocked by REVOKE and by current_setting gate") would describe a body that no longer has the role gate. Documentation inconsistency, not a security issue. | Append `COMMENT ON FUNCTION ... IS '...';` for both functions at the end of the rollback block with the original text. Non-blocking. |

## Standards applied

- `agent-os/standards/supabase/security-definer-trigger-bypass.md` (canonical role gate pattern)
- `agent-os/standards/supabase/rls-pragmatic.md`
- `agent-os/standards/database/migration-safety.md`
- `agent-os/standards/database/function-security.md`
- `agent-os/standards/global/security-first.md`

## Cross-refs

- Original baseline: `docs/qa/baselines/2026-05-03-security-baseline.md` (P0-1, P0-2)
- Phase 5 closure: `docs/qa/baselines/2026-05-05-phase-5-closure.md` (P0 status table)
- Migration: `supabase/migrations/20260504015505_security_p0_revoke_authenticated_grants.sql`
- Canonical pattern: `supabase/migrations/20260412172855_legal_pages_default_content.sql:319-323`
