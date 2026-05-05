-- Security audit RPC: enumerate SECURITY DEFINER functions in public schema
-- and their EXECUTE grants per role.
--
-- Purpose: provides a machine-readable list for the P1-1 smoke test.
--   test:critical asserts no SECURITY DEFINER function is callable by
--   anon/authenticated unless it is in the explicit allow-list.
--
-- Caller: service_role only (admin + test gate).
--   The test apps/web/tests/unit/security/security-definer-grants.test.ts
--   calls this at deploy time to verify that squashing migrations does not
--   re-introduce stale GRANTs.
--
-- Standard: supabase/security-definer-trigger-bypass (P1-1 recommendation)
-- Refs: docs/qa/baselines/2026-05-03-security-baseline.md (P1-1)

CREATE OR REPLACE FUNCTION public.get_security_definer_grants()
RETURNS TABLE(
  function_name text,
  grantee       text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT
    p.proname::text  AS function_name,
    r.rolname::text  AS grantee
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  CROSS JOIN pg_roles r
  WHERE n.nspname = 'public'
    AND p.prosecdef = true
    AND r.rolname IN ('anon', 'authenticated')
    AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')
  ORDER BY p.proname, r.rolname;
$$;

REVOKE ALL ON FUNCTION public.get_security_definer_grants() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_security_definer_grants() TO service_role;

COMMENT ON FUNCTION public.get_security_definer_grants() IS
  'Security audit: returns anon/authenticated EXECUTE grants on SECURITY DEFINER functions in public schema. Consumer: apps/web/tests/unit/security/security-definer-grants.test.ts';
