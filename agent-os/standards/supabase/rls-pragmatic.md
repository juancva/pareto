# RLS: Pragmatic Row Level Security

Fewer comprehensive policies > many narrow ones.
Multiple policies for the same operation are OR-ed (security risk).

## Critical Rule

```sql
-- BAD: Two SELECT policies = OR-ed (either passes)
CREATE POLICY "authors see own" ON posts FOR SELECT
  USING (author_id = auth.uid());
CREATE POLICY "users see published" ON posts FOR SELECT
  USING (status = 'published');
-- Result: authors see ALL their posts even if unpublished,
-- AND users see all published. No combined check.

-- GOOD: One comprehensive SELECT policy
CREATE POLICY "post_select" ON posts FOR SELECT USING (
  (
    -- Owner sees own posts
    author_id = auth.uid()
  ) OR (
    -- Others see only published + active
    status = 'published'
    AND deleted_at IS NULL
    AND deactivated_at IS NULL
  )
);
```

## Policy Count Guide

| Table type | Policies needed |
|-----------|----------------|
| User-owned data (profiles) | 1 SELECT, 1 UPDATE |
| Content (posts, products) | 1 SELECT, 1 INSERT, 1 UPDATE |
| Transactions (purchases) | 1 SELECT, 1 INSERT (no update/delete) |
| Lookup tables | 1 SELECT (public read) |
| Admin-only tables | 1 per operation (admin role check) |

## Performance Rules

- Index EVERY column used in RLS USING/WITH CHECK
- **Use `(SELECT auth.uid())` pattern — 99%+ speedup** (caches per query, not per row)
- Composite indexes for membership: `(user_id, account_id)`
- Partial indexes for soft delete: `WHERE deleted_at IS NULL`

```sql
-- ❌ SLOW — auth.uid() called once per row
USING (user_id = auth.uid())

-- ✅ FAST — auth.uid() called once per statement (cached)
USING (user_id = (SELECT auth.uid()))
```

## 8 Common Mistakes (RLS)

1. **Not enabling RLS** — 170+ apps in 2025 were breached for this reason. Enable on every table.
2. **Enabled RLS with no policies** — returns zero rows with no error. Silent failure.
3. **Testing in Supabase SQL Editor** — editor runs as superuser, bypasses RLS. Always test via client SDK.
4. **Missing `WITH CHECK` on INSERT/UPDATE** — `USING` only filters reads. Without `WITH CHECK`, users can insert with any `user_id`.
5. **Not specifying `TO authenticated`** — policy runs for `anon` users too. Add `TO authenticated` to skip anon.
6. **No indexes on policy columns** — can cause 50x slowdowns at scale.
7. **Forgetting `auth.uid()` returns null for unauthenticated** — three-valued SQL logic causes unexpected results.
8. **Complex joins inside policies** — extract to a `SECURITY DEFINER` helper function instead.

## INSERT/UPDATE Parity (Real Exploit Class)

Business logic in INSERT policy MUST be mirrored in UPDATE policy.

```sql
-- BAD: INSERT validates, UPDATE doesn't
CREATE POLICY "insert_post" ON posts FOR INSERT
  WITH CHECK (author_id = auth.uid() AND has_license());
CREATE POLICY "update_post" ON posts FOR UPDATE
  USING (author_id = auth.uid());  -- missing has_license()!
-- Exploit: user loses access → can still UPDATE existing posts

-- GOOD: same conditions in both
CREATE POLICY "insert_post" ON posts FOR INSERT
  WITH CHECK (author_id = auth.uid() AND has_license());
CREATE POLICY "update_post" ON posts FOR UPDATE
  USING (author_id = auth.uid() AND has_license())
  WITH CHECK (author_id = auth.uid() AND has_license());
```

## NULL / three-valued logic (the silent leak)

Mistake #7 expanded: in SQL a comparison is not just true/false. When either side is `NULL`, the result is `NULL`, which a policy treats as "deny". That is safe for the simple case but leaks through `OR`, negation, and `WITH CHECK`.

```sql
-- SAFE: NULL owner_id => (NULL = uid) => NULL => deny. Anon (uid NULL) also denied.
CREATE POLICY "read_own" ON docs FOR SELECT
  USING (owner_id = (SELECT auth.uid()));

-- LEAK RISK: if is_public is NULL, (FALSE OR NULL) => NULL => deny (ok),
-- but a row with is_public NULL that SHOULD be private-by-default behaves
-- inconsistently across branches. Default the column NOT NULL or COALESCE it.
CREATE POLICY "read_or_public" ON docs FOR SELECT
  USING (owner_id = (SELECT auth.uid()) OR COALESCE(is_public, false));

-- WITH CHECK is the leaky write vector: a NULL field can slip past an
-- assumed constraint. Make the guarded column NOT NULL or check explicitly.
```

Rules:
- Default lifecycle/permission columns `NOT NULL` so a missing value can never satisfy a comparison by accident.
- In `OR`/negation policies, `COALESCE(nullable_flag, false)` so a NULL never flips the branch.
- `auth.uid()` is `NULL` for `anon`. Pair with `TO authenticated` (mistake #5) so anon never reaches the comparison.

**Universal principle (cross-stack):** an access rule that compares two values MUST decide explicitly what happens when either side is null. Never let the engine decide.
- **Convex / TS:** the same footgun is `undefined === undefined => true`. An anon user (`userId` undefined) matches a doc with no owner (`ownerId` undefined). Guard first: `if (!userId) throw; if (doc.ownerId !== userId) throw;`. Never compare before asserting the identity exists.

## FORCE ROW LEVEL SECURITY

By default, table owners (the `postgres` role) bypass RLS even when it's enabled. Use `FORCE ROW LEVEL SECURITY` on tables where the owner might execute queries (e.g., via SECURITY DEFINER functions, triggers, or direct psql).

```sql
-- BAD: postgres bypasses RLS on this table
ALTER TABLE public.system_logs ENABLE ROW LEVEL SECURITY;

-- GOOD: even postgres must pass RLS policies
ALTER TABLE public.system_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_logs FORCE ROW LEVEL SECURITY;
```

Apply to tables with sensitive data (logs, audit trails, financial records). Not needed on tables where only `authenticated`/`anon` roles query.

## Anti-patterns

- Multiple policies for same operation on same table
- `FOR ALL` policies (use explicit SELECT/INSERT/UPDATE/DELETE)
- Complex joins inside policies (use helper functions instead)
- No indexes on RLS-referenced columns
- Widening access just to enable Realtime
- INSERT policy without matching UPDATE conditions (privilege escalation)

## Helper Functions > Complex Policies

```sql
-- Instead of complex RLS joins, create a cached helper
CREATE FUNCTION is_account_member(p_account_id uuid)
RETURNS boolean
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM account_members
    WHERE user_id = (SELECT auth.uid())
    AND account_id = p_account_id
    AND deleted_at IS NULL
  );
$$ LANGUAGE sql STABLE;
```

## Function Security (ALL functions)

- ALL functions MUST have explicit `SET search_path`
- Helper functions: `SET search_path = pg_catalog, public`
- SECURITY DEFINER: `SET search_path = pg_temp, pg_catalog, public`

## Testing this standard (pgTAP)

The INSERT/UPDATE parity rule is the highest-value test in this standard: missing parity is
privilege escalation. Use pgTAP with `supabase-test-helpers` (full setup and helper reference
in `global/testing-strategy` under "RLS testing").

```sql
-- supabase/tests/posts-parity.test.sql
begin;
select plan(3);

select tests.create_supabase_user('owner@test.com');
select tests.create_supabase_user('non_member@test.com');

-- Owner inserts a post legitimately (precondition)
select tests.authenticate_as('owner@test.com');
insert into posts (id, author_id, title, status)
  values (gen_random_uuid(), tests.get_supabase_uid('owner@test.com'), 'first', 'draft');

-- 1. INSERT must reject non-author (SQL-level rejection)
select tests.authenticate_as('non_member@test.com');
select throws_ok(
  $$ insert into posts (author_id, title, status)
     values (tests.get_supabase_uid('owner@test.com'), 'spoof', 'draft') $$,
  '42501',
  'INSERT policy blocks non-author'
);

-- 2. UPDATE must reject non-author with the SAME condition (parity check)
--    Silent failure: lives_ok plus value assertion
select lives_ok(
  $$ update posts set title = 'hacked'
     where author_id = tests.get_supabase_uid('owner@test.com') $$,
  'UPDATE returns 0 rows when non-author tries to mutate'
);

select is(
  (select title from posts where author_id = tests.get_supabase_uid('owner@test.com')),
  'first',
  'UPDATE policy mirrors INSERT policy: title was not changed'
);

select * from finish();
rollback;
```

If only the INSERT test would pass and the UPDATE test would silently mutate the row,
that is the privilege-escalation bug this section names. Write both tests for every
INSERT policy with a business condition (`has_license`, `is_account_member`, etc.).

See also: `global/testing-strategy` (full pgTAP setup, helpers, conventions),
`supabase/rls-silent-failures` (client SDK pattern for the same UPDATE/DELETE 200 + 0 rows behavior).
