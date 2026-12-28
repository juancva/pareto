CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;
DROP EXTENSION IF EXISTS pg_graphql;

CREATE SCHEMA identity_private;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

CREATE FUNCTION public.assert_internal_role(p_allow_direct boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_role text;
BEGIN
  v_role := current_setting('role', true);

  IF p_allow_direct AND v_role = 'none' THEN
    RETURN;
  END IF;

  IF v_role IS NULL
     OR v_role NOT IN ('service_role', 'supabase_admin', 'postgres') THEN
    RAISE EXCEPTION 'service_role required'
      USING ERRCODE = '42501';
  END IF;
END;
$$;
COMMENT ON FUNCTION public.assert_internal_role(boolean) IS 'Accepts service_role, supabase_admin and postgres, and refuses NULL and any other role. With p_allow_direct it also accepts ''none'', the role of a direct database connection: seeds, migrations and scheduled jobs.';
GRANT EXECUTE ON FUNCTION public.assert_internal_role(boolean) TO service_role;

CREATE FUNCTION public.new_public_id(p_type text)
RETURNS text
LANGUAGE sql SET search_path = ''
AS $$
  SELECT p_type || '_' || string_agg(
    substr(
      '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz',
      (('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 58)::int + 1,
      1
    ),
    ''
  )
  FROM generate_series(1, 16);
$$;
COMMENT ON FUNCTION public.new_public_id(text) IS 'The default of public_id. Sixteen characters carry more than 90 random bits, so, as with a UUID, the same ID is never given twice, not even after its owner is erased. The unique index is the last guard.';
GRANT EXECUTE ON FUNCTION public.new_public_id(text) TO service_role;

CREATE FUNCTION identity_private.enforce_public_id()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'A public ID never changes' USING ERRCODE = '42501';
END;
$$;

CREATE FUNCTION public.immutable_unaccent(text)
RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE SET search_path = ''
AS $$
  SELECT extensions.unaccent($1)
$$;
COMMENT ON FUNCTION public.immutable_unaccent(text) IS 'An index needs an immutable function, and extensions.unaccent() is only stable because its dictionary could change.';
GRANT EXECUTE ON FUNCTION public.immutable_unaccent(text) TO anon, authenticated, service_role;

CREATE FUNCTION public.search_pattern(p_search text)
RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT '%' || replace(replace(replace(
    NULLIF(public.immutable_unaccent(TRIM(p_search)), ''), '\', '\\'), '%', '\%'), '_', '\_') || '%'
$$;
COMMENT ON FUNCTION public.search_pattern(text) IS 'What a person typed, as the pattern of an ILIKE against public.immutable_unaccent(column), or NULL when there is nothing to search. It escapes after it removes the accents, because unaccent turns a full-width percent sign into a wildcard.';

CREATE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO service_role;

CREATE FUNCTION public.set_audit_user()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by = COALESCE(NEW.created_by, (SELECT public.get_my_actor_id()));
    NEW.updated_by = COALESCE(NEW.updated_by, (SELECT public.get_my_actor_id()));
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.updated_by = COALESCE((SELECT public.get_my_actor_id()), NEW.updated_by);
  END IF;
  RETURN NEW;
END;
$$;
GRANT EXECUTE ON FUNCTION public.set_audit_user() TO service_role;

CREATE FUNCTION public.get_tables_without_rls()
RETURNS TABLE(table_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT c.relname::text
  FROM pg_catalog.pg_class c
  WHERE c.relnamespace = 'public'::regnamespace
    AND c.relkind IN ('r', 'p')
    AND NOT c.relrowsecurity
  ORDER BY c.relname;
$$;
COMMENT ON FUNCTION public.get_tables_without_rls() IS 'Security audit: public tables with row level security off. Consumer: apps/web/tests/integration/rls/tables-have-rls.integration.test.ts';
GRANT EXECUTE ON FUNCTION public.get_tables_without_rls() TO service_role;

CREATE FUNCTION public.get_client_table_privileges()
RETURNS TABLE(table_name text, grantee text, privilege text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT c.relname::text,
    CASE WHEN acl.grantee = 0 THEN 'public' ELSE acl.grantee::pg_catalog.regrole::text END,
    acl.privilege_type
  FROM pg_catalog.pg_class c
  CROSS JOIN LATERAL (
    SELECT * FROM pg_catalog.aclexplode(c.relacl)
    UNION
    SELECT column_acl.*
    FROM pg_catalog.pg_attribute a
    CROSS JOIN LATERAL pg_catalog.aclexplode(a.attacl) column_acl
    WHERE a.attrelid = c.oid AND NOT a.attisdropped
  ) acl
  WHERE c.relnamespace = 'public'::pg_catalog.regnamespace
    AND c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
    AND (acl.grantee = 0
      OR acl.grantee IN ('anon'::pg_catalog.regrole, 'authenticated'::pg_catalog.regrole))
$$;
GRANT EXECUTE ON FUNCTION public.get_client_table_privileges() TO service_role;

CREATE FUNCTION public.get_client_callable_functions()
RETURNS TABLE(function_name text, grantee text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT p.proname::text, r.rolname::text
  FROM pg_catalog.pg_proc p
  CROSS JOIN pg_catalog.pg_roles r
  WHERE p.pronamespace = 'public'::regnamespace
    AND r.rolname IN ('anon', 'authenticated')
    AND pg_catalog.has_function_privilege(r.rolname, p.oid, 'EXECUTE')
  ORDER BY p.proname, r.rolname;
$$;
COMMENT ON FUNCTION public.get_client_callable_functions() IS 'Security audit: public functions that anon or authenticated may execute. Consumer: apps/web/tests/integration/rls/callable-functions.integration.test.ts';
GRANT EXECUTE ON FUNCTION public.get_client_callable_functions() TO service_role;
