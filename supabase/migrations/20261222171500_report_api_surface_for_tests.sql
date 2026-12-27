CREATE FUNCTION public.get_client_callable_functions() RETURNS TABLE(function_name text, grantee text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT p.proname::text, r.rolname::text
  FROM pg_catalog.pg_proc p
  CROSS JOIN pg_catalog.pg_roles r
  WHERE p.pronamespace = 'public'::regnamespace
    AND r.rolname IN ('anon', 'authenticated')
    AND pg_catalog.has_function_privilege(r.rolname, p.oid, 'EXECUTE')
  ORDER BY p.proname, r.rolname;
$$;

CREATE FUNCTION public.get_tables_without_rls() RETURNS TABLE(table_name text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  SELECT c.relname::text
  FROM pg_catalog.pg_class c
  WHERE c.relnamespace = 'public'::regnamespace
    AND c.relkind IN ('r', 'p')
    AND NOT c.relrowsecurity
  ORDER BY c.relname;
$$;

REVOKE ALL ON FUNCTION public.get_client_callable_functions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_client_callable_functions() TO service_role;
REVOKE ALL ON FUNCTION public.get_tables_without_rls() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_tables_without_rls() TO service_role;

COMMENT ON FUNCTION public.get_client_callable_functions() IS 'Security audit: public functions that anon or authenticated may execute. Consumer: apps/web/tests/integration/rls/callable-functions.integration.test.ts';
COMMENT ON FUNCTION public.get_tables_without_rls() IS 'Security audit: public tables with row level security off. Consumer: apps/web/tests/integration/rls/tables-have-rls.integration.test.ts';

DROP FUNCTION public.get_security_definer_grants();
