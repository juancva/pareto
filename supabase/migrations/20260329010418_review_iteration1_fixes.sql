-- Review iteration 1: explicit SELECT columns in app_settings RPCs
-- Adds value_type and is_public to the return type (previously only key, value, description).

-- get_app_settings: DROP required because return type changes
DROP FUNCTION IF EXISTS public.get_app_settings();
CREATE FUNCTION public.get_app_settings()
RETURNS TABLE (key text, value jsonb, description text, value_type text, is_public boolean)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT a.key, a.value, a.description, a.value_type, a.is_public
  FROM public.app_settings a
  WHERE a.deleted_at IS NULL
  ORDER BY a.key;
$$;

COMMENT ON FUNCTION public.get_app_settings() IS
  'Returns all global app settings with explicit columns (no audit fields).';

GRANT EXECUTE ON FUNCTION public.get_app_settings() TO authenticated;

-- get_public_app_settings: DROP required because return type changes
DROP FUNCTION IF EXISTS public.get_public_app_settings();
CREATE FUNCTION public.get_public_app_settings()
RETURNS TABLE (key text, value jsonb, description text, value_type text, is_public boolean)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT a.key, a.value, a.description, a.value_type, a.is_public
  FROM public.app_settings a
  WHERE a.is_public = true
    AND a.deleted_at IS NULL
  ORDER BY a.key;
$$;

COMMENT ON FUNCTION public.get_public_app_settings() IS
  'Returns public app settings with explicit columns. Anonymous-safe.';

GRANT EXECUTE ON FUNCTION public.get_public_app_settings() TO anon, authenticated;
