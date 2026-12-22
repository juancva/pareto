-- replaces update_my_profile from 20261222173735_block_writes_from_deactivated_users.sql
CREATE OR REPLACE FUNCTION public.update_my_profile(p_first_name text DEFAULT NULL::text, p_last_name text DEFAULT NULL::text, p_avatar_url text DEFAULT NULL::text, p_timezone text DEFAULT NULL::text, p_theme_preference text DEFAULT NULL::text, p_clear_first_name boolean DEFAULT false, p_clear_last_name boolean DEFAULT false, p_clear_avatar_url boolean DEFAULT false, p_clear_timezone boolean DEFAULT false)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid    uuid;
  v_result json;
BEGIN
  v_uid := public.require_active_user();

  p_first_name       := NULLIF(TRIM(p_first_name),       '');
  p_last_name        := NULLIF(TRIM(p_last_name),        '');
  p_timezone         := NULLIF(TRIM(p_timezone),         '');
  p_theme_preference := NULLIF(TRIM(p_theme_preference), '');

  IF p_first_name IS NOT NULL AND (length(p_first_name) < 2 OR length(p_first_name) > 100) THEN
    RAISE EXCEPTION 'first_name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  IF p_last_name IS NOT NULL AND (length(p_last_name) < 2 OR length(p_last_name) > 100) THEN
    RAISE EXCEPTION 'last_name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  IF p_avatar_url IS NOT NULL THEN
    IF length(p_avatar_url) > 2048 THEN
      RAISE EXCEPTION 'avatar_url must be 2048 characters or fewer'
        USING ERRCODE = '22023';
    END IF;
    IF p_avatar_url LIKE '%://%' OR position('/' in p_avatar_url) = 0 THEN
      RAISE EXCEPTION 'avatar_url must be a storage path (e.g., uuid/avatar.webp), not a full URL'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  IF p_theme_preference IS NOT NULL AND p_theme_preference NOT IN ('light', 'dark', 'system') THEN
    RAISE EXCEPTION 'theme_preference must be one of: light, dark, system'
      USING ERRCODE = '22023';
  END IF;

  PERFORM 1
  FROM public.organizations
  WHERE id = (SELECT organization_id FROM public.profiles WHERE id = v_uid)
  FOR NO KEY UPDATE;

  UPDATE public.profiles
  SET
    first_name = CASE
      WHEN p_clear_first_name THEN NULL
      WHEN p_first_name IS NOT NULL THEN p_first_name
      ELSE first_name
    END,
    last_name = CASE
      WHEN p_clear_last_name THEN NULL
      WHEN p_last_name IS NOT NULL THEN p_last_name
      ELSE last_name
    END,
    avatar_url = CASE
      WHEN p_clear_avatar_url THEN NULL
      WHEN p_avatar_url IS NOT NULL THEN p_avatar_url
      ELSE avatar_url
    END,
    timezone = CASE
      WHEN p_clear_timezone THEN NULL
      WHEN p_timezone IS NOT NULL THEN p_timezone
      ELSE timezone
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
    'organization_id',         organization_id,
    'email',                   email,
    'first_name',              first_name,
    'last_name',               last_name,
    'avatar_url',              avatar_url,
    'timezone',                timezone,
    'theme_preference',        theme_preference,
    'app_role',                app_role,
    'is_active',               is_active,
    'deactivated_at',          deactivated_at,
    'created_at',              created_at,
    'updated_at',              updated_at,
    'org_role',                org_role
  ) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF p_first_name IS NOT NULL AND NOT p_clear_first_name THEN
    UPDATE public.organizations
    SET name = LEFT(p_first_name, 85) || '''s organization',
        updated_at = now(),
        updated_by = v_uid
    WHERE id = (
      SELECT organization_id
      FROM public.profiles
      WHERE id = v_uid AND org_role = 'owner' AND deleted_at IS NULL
    )
      AND is_name_custom = false
      AND deleted_at IS NULL;
  END IF;

  RETURN v_result;
END;
$function$;

COMMENT ON FUNCTION public.update_my_profile(text, text, text, text, text, boolean, boolean, boolean, boolean) IS 'Updates current user profile fields including theme_preference. A new first name also renames the organization, only when the caller is its owner and nobody has customized the name. SECURITY DEFINER to write organizations table.';
