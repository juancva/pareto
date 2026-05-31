---
TITLE: Post-Squash Hardening Protocol
AI_CONTEXT: Read before, during, and after any migration squash. Defines the post-squash hardening migration pattern that prevents two classes of silent regression introduced by `supabase db dump` / `pg_dump`.
DEPENDENCIES:
  - agent-os/standards/supabase/audit-log-rpc.md
  - agent-os/standards/supabase/realtime-by-default.md
  - agent-os/standards/database/migration-safety.md
  - docs/decisions/0095-re-squash-baseline-absorb-forward-migrations.md
  - docs/decisions/0096-post-squash-hardening-protocol.md
TECH: [supabase, database]
---

# Post-Squash Hardening Protocol

**Policy (CRITICAL):** After every migration squash that uses `supabase db dump` (which delegates to `pg_dump`), a hardening migration MUST land in the same commit as the squashed baseline. The squash silently regresses two classes of security primitive; the hardening migration re-asserts them.

## The two regression classes

| Class | Mechanism | Symptom |
|---|---|---|
| A. Function grant defaults | `pg_dump` re-emits its default `REVOKE ALL FROM PUBLIC; GRANT ALL TO anon, authenticated, service_role` on every public function, regardless of any prior intentional REVOKE | Internal-only `SECURITY DEFINER` functions become callable from `anon` and `authenticated` even when the original REVOKE was committed in a prior migration |
| B. Cross-schema policies skipped | `pg_dump --schema=public` (the default for `supabase db dump`) does NOT export policies on tables outside `public` | Policies on `realtime.messages`, `storage.objects` (sometimes), and any other schema disappear from the squash baseline; subscribers / accessors silently fail closed |

Both classes are non-exploitable today when defense-in-depth holds (inline `assert_internal_role()` gates, RLS `WITH CHECK` on the underlying table), but they break the documented two-layer contract that forks inherit.

## Grant mechanism (CRITICAL): PUBLIC vs explicit

The Class A REVOKE must target the right grantee or it is a silent no-op. In Postgres **every function is EXECUTE-able by `PUBLIC` by default** (since v11). A function only loses that if its creation migration ran `REVOKE EXECUTE ... FROM PUBLIC`. So two ACL shapes exist after a `pg_dump` squash:

| ACL shape | How `anon`/`authenticated` reach it | Correct REVOKE |
|---|---|---|
| Explicit-grant (creation migration did `REVOKE FROM PUBLIC` + `GRANT TO <roles>`) | explicit `anon=X` / `authenticated=X` entries | `REVOKE ... FROM anon, authenticated` works |
| Default-PUBLIC (creation migration never revoked PUBLIC) | the `=X/` PUBLIC grant in the ACL | `REVOKE ... FROM anon, authenticated` is a **no-op**; you MUST `REVOKE ... FROM PUBLIC` |

Most functions are the second shape. **Default to `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated`** (covers both shapes idempotently). To verify a function's shape: `\df+` or `SELECT proacl FROM pg_proc WHERE proname = '...'` (an entry beginning `=X/` means PUBLIC has EXECUTE). `service_role` carries its own explicit grant, so revoking PUBLIC does not strand it; confirm with `proacl ~ 'service_role=X'` before relying on this.

**Keep-authenticated, drop-anon (the common case):** when access is via PUBLIC and the function must stay callable by `authenticated` (an authenticated RPC, or a helper called inside an RLS policy evaluated as the user), `REVOKE FROM PUBLIC` alone also drops `authenticated`. Pair it: `REVOKE EXECUTE ... FROM PUBLIC, anon;` then `GRANT EXECUTE ... TO authenticated;` to pin the intended end-state.

**Two gotchas that decide whether a grant can be dropped:**
1. **Index-expression evaluation checks EXECUTE at DML time** (empirically verified). A function used in a functional index (e.g. `immutable_unaccent` in a trigram GIN index) MUST keep EXECUTE for any role that WRITES the table, or the next INSERT/UPDATE throws `permission denied for function`. Triggers do NOT have this property (the firing role needs no EXECUTE); RLS, CHECK, and index expressions DO.
2. **Vendor-owned extension functions cannot be revoked by the migration role.** `hypopg_*` / `index_advisor` are owned by `supabase_admin` and the migration runs as `postgres` (not a superuser on Supabase). `REVOKE` warns "no privileges could be revoked"; `SET ROLE supabase_admin` raises "permission denied". Leave them; document the non-action.

Reference instance: the 2026-05-24 squash's hardening (`20260531011802`) only fixed explicit-grant functions; ~48 default-PUBLIC functions stayed anon-executable until `20260531032538_anon_grant_least_privilege` revoked PUBLIC. See `docs/qa/2026-05-31-anon-grant-audit-handoff.md`.

## When this applies

Every squash that uses `supabase db dump`. Skip ONLY when the squash was performed via in-place edit (per ADR-0095 procedure: copy the prior baseline, hand-apply forward migrations). In-place edits preserve grants and cross-schema policies by construction.

Detect the squash method:
- File header contains `-- Dumped from database version` + `SET row_security = off` → `pg_dump` (hardening REQUIRED)
- File has hand-curated comments, `RESET search_path;` final line, extension prelude with explanatory comments → in-place (hardening NOT required)

## Required hardening migration

Name pattern: `<timestamp>_post_squash_security_hardening.sql` (real UTC timestamp from `date -u +%Y%m%d%H%M%S`).

Structure (3 sections, idempotent throughout):

```sql
-- Section A: REVOKE EXECUTE on internal-only SECURITY DEFINER functions. Each
-- REVOKE needs the FULL function signature (parameter list) for overload resolution.
-- Include PUBLIC (default grant) -- a bare "FROM anon, authenticated" no-ops on any
-- function that never revoked PUBLIC at creation (see "Grant mechanism" above).
REVOKE EXECUTE ON FUNCTION public.log_audit_event(p_user_id uuid, ...) FROM PUBLIC, anon, authenticated;
-- repeat for every internal-only SECURITY DEFINER function (service_role explicit grant survives)

-- Keep-authenticated variant: drop anon + PUBLIC, then pin authenticated.
REVOKE EXECUTE ON FUNCTION public.get_my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;

-- Section B: Re-create policies on tables outside `public` schema
DROP POLICY IF EXISTS "Admin realtime topics" ON realtime.messages;
CREATE POLICY "Admin realtime topics" ON realtime.messages
  FOR SELECT TO authenticated
  USING (...);
-- repeat for every cross-schema policy

-- Section C (optional): Re-issue policies where `TO <role>` clause regressed
DROP POLICY IF EXISTS "User can upload own avatar" ON storage.objects;
CREATE POLICY "User can upload own avatar" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (...);
```

## Pre-squash inventory (MUST collect before squashing)

Before running `supabase db dump`, capture the current grant + policy state so the hardening migration can re-assert it exactly:

```bash
# Inventory function grants (filter to SECURITY DEFINER funcs that should be internal-only)
docker exec <supabase_db_container> psql -U postgres -d postgres -c "
  SELECT proname,
         pg_get_function_identity_arguments(oid) AS signature,
         proacl::text AS grants
  FROM pg_proc
  WHERE pronamespace = 'public'::regnamespace AND prosecdef = true
  ORDER BY proname;
" > pre-squash-function-grants.txt

# Inventory policies on non-public schemas
docker exec <supabase_db_container> psql -U postgres -d postgres -c "
  SELECT schemaname, tablename, policyname, roles::text, cmd, qual, with_check
  FROM pg_policies
  WHERE schemaname NOT IN ('public')
  ORDER BY schemaname, tablename, policyname;
" > pre-squash-cross-schema-policies.txt
```

These two files become the source of truth for the hardening migration.

## Post-squash verification (MANDATORY before commit)

After applying both the squash baseline + the hardening migration via `supabase db reset`:

```sql
-- Verify Section A: no anon/authenticated EXECUTE on internal-only functions
SELECT proname,
       CASE WHEN proacl::text ILIKE '%anon=X%' OR proacl::text ILIKE '%authenticated=X%'
            THEN 'STILL EXPOSED' ELSE 'LOCKED' END AS status
FROM pg_proc
WHERE proname IN (<list of internal-only function names>)
ORDER BY proname;

-- Verify Section B: cross-schema policies present
SELECT schemaname, tablename, policyname, roles::text
FROM pg_policies
WHERE schemaname IN ('realtime', 'storage')
ORDER BY schemaname, tablename;

-- Compare against pre-squash-*.txt: every row must match
```

If any check fails, the squash is BLOCKED until the hardening migration is fixed.

## Alternative: in-place edit (per ADR-0095)

The squash MAY skip the dump entirely by copying the prior baseline and hand-applying forward migrations. This avoids both regression classes by construction but is more error-prone for large changesets. Use when:

- Forward migrations introduce < 10 new objects (functions, tables, policies)
- The cost of writing the hardening migration exceeds the cost of manual edits
- The team has time for full `pnpm test:pr` + `pnpm build` + `db reset` verification

Otherwise, prefer `db dump` + hardening migration (this protocol).

## Why this exists

The 2026-05-19 squash on Pareto (commit `d4900a4`) used `pg_dump` and silently regressed:
- 8 internal-only `SECURITY DEFINER` functions (audit log, push tokens, notifications) became callable by `anon` and `authenticated` (inline role gates still blocked at runtime; two-layer defense was broken to one)
- 2 SELECT policies on `realtime.messages` disappeared; 5 admin realtime features silently received zero events on a fresh `db reset`
- 3 avatar storage policies regressed to `{public}` role (USING predicates still failed closed for anon)

The iter-9 security audit (2026-05-22) caught all three. This standard codifies the prevention.

## Related

- ADR-0095: original re-squash decision (in-place edit procedure)
- ADR-0096: post-squash hardening protocol (this standard's decision context)
- Memory: `supabase-db-dump-gotchas.md` (operational gotchas)
- Standard: `agent-os/standards/supabase/audit-log-rpc.md` (REVOKE rule for function creation)
- Standard: `agent-os/standards/supabase/realtime-broadcast-hardening.md` (two-layer realtime authorization)
