ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

DROP EXTENSION IF EXISTS index_advisor;
DROP EXTENSION IF EXISTS hypopg;
CREATE EXTENSION hypopg WITH SCHEMA extensions;
CREATE EXTENSION index_advisor WITH SCHEMA extensions;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON public.app_settings, public.legal_pages TO anon;

DROP POLICY app_settings_insert ON public.app_settings;
DROP POLICY app_settings_update ON public.app_settings;
DROP POLICY organizations_update ON public.organizations;
DROP POLICY profiles_insert ON public.profiles;
DROP POLICY profiles_update ON public.profiles;
DROP POLICY users_insert_own_consents ON public.user_consents;
DROP POLICY user_files_insert ON public.user_files;
DROP POLICY user_files_update ON public.user_files;
DROP POLICY user_files_delete ON public.user_files;

DROP POLICY files_insert ON storage.objects;
DROP POLICY files_update ON storage.objects;
DROP POLICY files_delete ON storage.objects;
DROP POLICY temp_insert ON storage.objects;
DROP POLICY temp_update ON storage.objects;
DROP POLICY temp_delete ON storage.objects;

DROP POLICY profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) AND deleted_at IS NULL);

CREATE FUNCTION public.get_client_table_privileges()
 RETURNS TABLE(table_name text, grantee text, privilege text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;

REVOKE ALL ON FUNCTION public.get_client_table_privileges() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_client_table_privileges() TO service_role;
