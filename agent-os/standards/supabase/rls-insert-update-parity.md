# RLS INSERT/UPDATE Parity (CRITICAL, inviolable)

MANDATORY policy: every table with business logic on its UPDATE policy MUST have a matching INSERT policy that enforces the SAME invariants. Missing parity = privilege escalation surface.

CLAUDE.md cites this rule as inviolable. This standard codifies the contract and verification procedure.

## Rules

1. **Every table that ENABLE+FORCE ROW LEVEL SECURITY** MUST have explicit INSERT, UPDATE, DELETE policies (or explicit `FOR INSERT WITH CHECK (false)` to block writes).
2. **INSERT policy invariants ⊇ UPDATE policy invariants**: if UPDATE locks a column (immutable) or gates by role, INSERT MUST do the same. Otherwise users can `INSERT` rows with escalated values that UPDATE later refuses to change.
3. **No INSERT policy = INSERT is denied by default** (RLS deny-by-default). This is acceptable ONLY when writes are intentionally routed through SECURITY DEFINER RPCs. Make the intent EXPLICIT via `FOR INSERT WITH CHECK (false)` policy with a comment.
4. **Triggers complement RLS, do not replace it**: `BEFORE INSERT` triggers that enforce invariants run AFTER the policy check passes. Both layers are required for defense in depth.

## Why this exists

Slice 1 review found `profiles` had a permissive UPDATE policy with column-lock invariants (via `protect_profile_fields` trigger) but NO INSERT policy. RLS DENY-BY-DEFAULT covered the gap operationally (no caller could INSERT directly because no policy permitted it), but the contract was implicit: a future migration adding any permissive INSERT policy "to fix admin tooling" would silently enable privilege escalation (newly-created user sets `app_role='admin'` on themselves on the INSERT path the UPDATE trigger would have blocked).

Slice 2 hardening migration `20260522182446` added `profiles_insert FOR INSERT WITH CHECK (false)` explicit. This standard codifies the pattern for all future tables.

## Code examples

```sql
-- BAD: UPDATE policy locks app_role, INSERT has no policy (implicit deny)
CREATE POLICY profiles_update ON profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND app_role = (SELECT app_role FROM profiles WHERE id = auth.uid()));
-- Missing: explicit INSERT policy. A future "fix" migration could re-enable INSERT
-- without re-creating the column lock.

-- GOOD: explicit block on INSERT + sister UPDATE invariant
CREATE POLICY profiles_insert ON profiles
  FOR INSERT WITH CHECK (false);
COMMENT ON POLICY profiles_insert ON profiles IS
  'Explicit block: profiles are created only by auto_create_profile() trigger '
  'on auth.users INSERT. Direct INSERT by authenticated callers is denied.';

CREATE POLICY profiles_update ON profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND app_role = (SELECT app_role FROM profiles WHERE id = auth.uid()));
```

## Verification SQL

Run on every migration that creates or alters policies:

```sql
-- All tables with UPDATE policies but missing INSERT policies
SELECT t.relname AS table_name,
       COUNT(*) FILTER (WHERE p.cmd = 'UPDATE') AS update_policies,
       COUNT(*) FILTER (WHERE p.cmd = 'INSERT') AS insert_policies
FROM pg_class t
JOIN pg_policy p ON p.polrelid = t.oid
WHERE t.relkind = 'r' AND t.relnamespace = 'public'::regnamespace
GROUP BY t.relname
HAVING COUNT(*) FILTER (WHERE p.cmd = 'UPDATE') > 0
   AND COUNT(*) FILTER (WHERE p.cmd = 'INSERT') = 0;
-- Expected: 0 rows. Each row is a parity gap requiring explicit `FOR INSERT WITH CHECK` policy.
```

## Skip conditions

NONE. The standard is inviolable. Tables routed via SECURITY DEFINER RPC still require explicit `WITH CHECK (false)` to document the contract.

## Related

- CLAUDE.md "Security Rules (CRITICAL, inviolable)" section
- `agent-os/standards/supabase/rls-pragmatic.md` (policy economy, fewer-better-policies)
- `agent-os/standards/supabase/rls-silent-failures.md` (ADR-0072: silent 0-row HTTP 200 returns)
- ADR-0011 (RLS pragmatic baseline)
