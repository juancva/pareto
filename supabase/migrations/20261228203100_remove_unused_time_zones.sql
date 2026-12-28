-- replaces get_my_profile from 20261227035001_resolve_the_app_actor.sql
CREATE OR REPLACE FUNCTION public.get_my_profile()
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_result json;
  v_user_id uuid := identity_private.session_actor(true);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  SELECT json_build_object(
    'id',                      p.id,
    'email',                   p.email,
    'first_name',              p.first_name,
    'last_name',               p.last_name,
    'avatar_url',              p.avatar_url,
    'theme_preference',        p.theme_preference,
    'app_role',                p.app_role,
    'is_active',               p.is_active,
    'deactivated_at',          p.deactivated_at,
    'created_at',              p.created_at,
    'updated_at',              p.updated_at
  ) INTO v_result
  FROM public.profiles p
  WHERE p.id = v_user_id
    AND p.deleted_at IS NULL;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$function$;

DROP FUNCTION public.update_my_profile(timestamptz, text, text, text, text, text, boolean, boolean);

-- replaces update_my_profile from 20261228193000_refuse_stale_or_invalid_profile_edits.sql
CREATE OR REPLACE FUNCTION public.update_my_profile(p_expected_updated_at timestamp with time zone, p_first_name text DEFAULT NULL::text, p_last_name text DEFAULT NULL::text, p_avatar_url text DEFAULT NULL::text, p_theme_preference text DEFAULT NULL::text, p_clear_avatar_url boolean DEFAULT false)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid        uuid;
  v_updated_at timestamptz;
  v_result     json;
BEGIN
  v_uid := public.require_active_user();

  p_first_name       := TRIM(p_first_name);
  p_last_name        := TRIM(p_last_name);
  p_theme_preference := NULLIF(TRIM(p_theme_preference), '');

  PERFORM public.assert_profile_fields(p_first_name, p_last_name, p_avatar_url);

  IF p_theme_preference IS NOT NULL AND p_theme_preference NOT IN ('light', 'dark', 'system') THEN
    RAISE EXCEPTION 'theme_preference must be one of: light, dark, system'
      USING ERRCODE = '22023';
  END IF;

  SELECT updated_at INTO v_updated_at
  FROM public.profiles
  WHERE id = v_uid AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;
  IF v_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_updated_at', v_updated_at)::text;
  END IF;

  UPDATE public.profiles
  SET
    first_name = COALESCE(p_first_name, first_name),
    last_name = COALESCE(p_last_name, last_name),
    avatar_url = CASE
      WHEN p_clear_avatar_url THEN NULL
      WHEN p_avatar_url IS NOT NULL THEN p_avatar_url
      ELSE avatar_url
    END,
    theme_preference = CASE
      WHEN p_theme_preference IS NOT NULL THEN p_theme_preference
      ELSE theme_preference
    END,
    updated_at = now(),
    updated_by = v_uid
  WHERE id = v_uid
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',                      id,
    'email',                   email,
    'first_name',              first_name,
    'last_name',               last_name,
    'avatar_url',              avatar_url,
    'theme_preference',        theme_preference,
    'app_role',                app_role,
    'is_active',               is_active,
    'deactivated_at',          deactivated_at,
    'created_at',              created_at,
    'updated_at',              updated_at
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.update_my_profile(timestamptz, text, text, text, text, boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_my_profile(timestamptz, text, text, text, text, boolean) TO authenticated, service_role;
COMMENT ON FUNCTION public.update_my_profile(timestamptz, text, text, text, text, boolean) IS
  'Updates the caller''s own profile. It raises 40001 when the profile changed after the caller loaded it.';

ALTER TABLE public.profiles DROP COLUMN timezone;
ALTER TABLE public.organizations DROP COLUMN timezone;
