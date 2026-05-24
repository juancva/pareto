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

## Cross-references

- `supabase/service-role-client` — how to instantiate the service-role client safely
- `supabase/rls-pragmatic` — RLS policy design and FORCE ROW LEVEL SECURITY usage
- `supabase/post-squash-hardening` — mandatory hardening migration after pg_dump-based squash (re-applies REVOKEs + cross-schema policies)
- `database/audit-fields` — audit field conventions for log tables
