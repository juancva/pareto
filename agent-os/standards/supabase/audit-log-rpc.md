# Audit Log RPC Pattern

Append-only log tables must be write-protected: insert only via `service_role`, never from `authenticated`.

## Migration checklist

```sql
-- 1. RPC: SECURITY DEFINER + REVOKE from authenticated
CREATE OR REPLACE FUNCTION public.log_X(...)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$ INSERT INTO public.X (...) VALUES (...); $$;

REVOKE EXECUTE ON FUNCTION public.log_X(...) FROM authenticated;
-- service_role retains EXECUTE (it bypasses REVOKE by design)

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

## Cross-references

- `supabase/service-role-client` — how to instantiate the service-role client safely
- `supabase/rls-pragmatic` — RLS policy design and FORCE ROW LEVEL SECURITY usage
- `database/audit-fields` — audit field conventions for log tables
