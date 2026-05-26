# Audit Log RPC Pattern

Append-only log tables must be write-protected: insert only via `service_role`, never from `authenticated`.

## Migration checklist

```sql
-- 1. RPC: SECURITY DEFINER + REVOKE from PUBLIC (not just authenticated)
CREATE OR REPLACE FUNCTION public.log_X(...)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$ INSERT INTO public.X (...) VALUES (...); $$;

-- CRITICAL: must REVOKE FROM PUBLIC first. Named roles inherit PUBLIC grants,
-- so REVOKE FROM authenticated alone leaves anon + authenticated with EXECUTE.
REVOKE ALL ON FUNCTION public.log_X(...) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_X(...) TO service_role;

-- 2. Table: FORCE ROW LEVEL SECURITY
ALTER TABLE public.X FORCE ROW LEVEL SECURITY;

-- 3. SELECT policy: explicit TO authenticated + admin check only
CREATE POLICY X_select_admin ON public.X
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));
```

## Rules

- No INSERT/UPDATE/DELETE RLS policies on log tables — writes go through the RPC only
- Never call log RPCs from the browser client (`createClient`) — only Edge Functions or server via `createServiceClient`
- `FORCE ROW LEVEL SECURITY` is required even though inserts come via SECURITY DEFINER
- SELECT always admin-only — users must never read raw logs from the client
- Do not grant `authenticated` EXECUTE on log RPCs even temporarily — use `service_role` path for all server-side writes
- Always `REVOKE ALL FROM PUBLIC, anon, authenticated` (not just `REVOKE FROM authenticated`). Named roles inherit PUBLIC grants; the shorter form silently leaves the vector open.
- After ANY migration squash, the REVOKE above MUST be re-asserted in a post-squash hardening migration. `supabase db dump` (pg_dump) re-emits its default `GRANT ALL ... TO anon, authenticated, service_role` on every public function, silently undoing the REVOKE. See `supabase/post-squash-hardening` for the protocol (pre-squash inventory + hardening migration + verification probes). This regression class is the 2026-05-22 ADR-0096 root cause.

## Writing audit FROM an admin/authenticated-facing RPC (do NOT call log_audit_event)

When a SECURITY DEFINER RPC that real users invoke (admin edits a user, changes a role, etc.) needs to write an audit row, it MUST write the row with a direct `INSERT INTO audit_logs`, NOT by calling `log_audit_event()`.

Reason: `log_audit_event` (and the other `log_*` helpers) gate on `assert_internal_role`, whose allowlist is `service_role`/`supabase_admin`/`postgres` (plus `none` for direct psql). A real admin calls the RPC through PostgREST with the session `role` GUC = `authenticated`. SECURITY DEFINER changes `current_user` (to postgres) but NOT the `role` GUC (see `supabase/security-definer-trigger-bypass`). So the helper raises `service_role required` (42501) and the ENTIRE RPC transaction aborts — the user-facing action silently fails with a misleading "permission" error.

```sql
-- BAD: admin RPC calls the gated helper; aborts for authenticated callers
PERFORM public.log_audit_event(p_user_id => v_actor, p_action => 'user.updated', ...);

-- GOOD: direct INSERT inside the DEFINER RPC (it owns INSERT privilege as postgres)
INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
VALUES (v_actor, 'user.updated', 'user', p_target::text, v_before, v_after);
```

The RPC's own `is_admin()` (or equivalent) guard at the top is the real authorization boundary; the helper's role gate is the wrong gate for a user-facing DEFINER path. `log_audit_event` stays the right tool ONLY for service_role/Edge-Function/seed contexts.

Precedent: `update_user_app_role`, `update_member_role` (2026-05-23), and `admin_update_user_profile` (2026-05-25, found via TestSprite TC013 — the audit write blocked ALL admin user edits). This is recurring; if a 4th case appears, consider an admin-context audit helper at the helper layer instead of repeating the direct INSERT.

Reviewer check: any RPC granted to `authenticated` that calls `log_audit_event`/`log_*` is a bug. Flag it.

## Cross-references

- `supabase/security-definer-trigger-bypass` — why the `role` GUC stays `authenticated` inside DEFINER functions (the root mechanism behind this rule)
- `supabase/service-role-client` — how to instantiate the service-role client safely
- `supabase/rls-pragmatic` — RLS policy design and FORCE ROW LEVEL SECURITY usage
- `supabase/post-squash-hardening` — mandatory hardening migration after pg_dump-based squash (re-applies REVOKEs + cross-schema policies)
- `database/audit-fields` — audit field conventions for log tables
