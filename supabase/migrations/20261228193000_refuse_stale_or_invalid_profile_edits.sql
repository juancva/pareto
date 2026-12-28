CREATE FUNCTION public.assert_profile_fields(p_first_name text, p_last_name text, p_avatar_url text)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
BEGIN
  IF length(p_first_name) NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION 'first_name must be between 2 and 100 characters' USING ERRCODE = '22023';
  END IF;

  IF length(p_last_name) NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION 'last_name must be between 2 and 100 characters' USING ERRCODE = '22023';
  END IF;

  IF length(p_avatar_url) > 2048 OR p_avatar_url !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[^/]+$' THEN
    RAISE EXCEPTION 'avatar_url must be a path in the avatars bucket, such as <user id>/photo.webp'
      USING ERRCODE = '22023';
  END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.assert_profile_fields(text, text, text) FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON FUNCTION public.assert_profile_fields(text, text, text) IS 'The rules for the name and photo of a Profile, for the functions that edit one. NULL means the field was not sent.';

DROP FUNCTION public.admin_update_user_profile(uuid, text, text, text, boolean, timestamptz);

-- replaces admin_update_user_profile from 20261227035001_resolve_the_app_actor.sql
CREATE FUNCTION public.admin_update_user_profile(p_user_id uuid, p_expected_updated_at timestamptz, p_first_name text DEFAULT NULL, p_last_name text DEFAULT NULL, p_avatar_url text DEFAULT NULL, p_clear_avatar boolean DEFAULT false)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor_id       uuid;
  v_before         public.profiles;
  v_after          public.profiles;
  v_changed_fields text[];
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_actor_id := public.get_my_actor_id();

  p_first_name := TRIM(p_first_name);
  p_last_name  := TRIM(p_last_name);
  PERFORM public.assert_profile_fields(p_first_name, p_last_name, p_avatar_url);

  SELECT * INTO v_before
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_before.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_updated_at', v_before.updated_at)::text;
  END IF;

  UPDATE public.profiles
     SET first_name = COALESCE(p_first_name, first_name),
         last_name  = COALESCE(p_last_name,  last_name),
         avatar_url = CASE
                        WHEN p_clear_avatar THEN NULL
                        ELSE COALESCE(p_avatar_url, avatar_url)
                      END,
         updated_at = now()
   WHERE id = p_user_id
   RETURNING * INTO v_after;
  IF v_after.id IS NULL THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002', HINT = 'profile_update_no_rows';
  END IF;
  v_changed_fields := array_remove(ARRAY[
    CASE WHEN v_before.first_name IS DISTINCT FROM v_after.first_name THEN 'first_name' END,
    CASE WHEN v_before.last_name  IS DISTINCT FROM v_after.last_name  THEN 'last_name'  END,
    CASE WHEN v_before.avatar_url IS DISTINCT FROM v_after.avatar_url THEN 'avatar_url' END
  ], NULL);
  IF cardinality(v_changed_fields) > 0 THEN
    INSERT INTO public.audit_logs (
      user_id, action, entity_type, entity_id, after_data
    ) VALUES (
      v_actor_id,
      'user.profile_updated',
      'user',
      p_user_id::text,
      jsonb_build_object('changed_fields', v_changed_fields)
    );
  END IF;

  RETURN json_build_object(
    'id',         v_after.id,
    'first_name', v_after.first_name,
    'last_name',  v_after.last_name,
    'avatar_url', v_after.avatar_url,
    'updated_at', v_after.updated_at
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_update_user_profile(uuid, timestamptz, text, text, text, boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_user_profile(uuid, timestamptz, text, text, text, boolean) TO authenticated, service_role;
COMMENT ON FUNCTION public.admin_update_user_profile(uuid, timestamptz, text, text, text, boolean) IS 'Admin edits the name or avatar of another user and writes the audit row itself, because log_audit_event rejects authenticated callers. It raises 40001 when the profile changed after the admin loaded it. With no field to change it only moves updated_at, which claims the profile before a role, email or avatar file is written.';

DROP FUNCTION public.update_user_app_role(uuid, text, timestamptz);

-- replaces update_user_app_role from 20261227035001_resolve_the_app_actor.sql
CREATE FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text, p_expected_updated_at timestamptz)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_subject uuid;
  v_caller_id           uuid := (SELECT public.get_my_actor_id());
  v_target_current_role text;
  v_updated_at          timestamptz;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  IF p_new_role NOT IN ('admin', 'standard') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: admin, standard', p_new_role
      USING ERRCODE = '22023';
  END IF;

  IF p_user_id = v_caller_id THEN
    RAISE EXCEPTION 'Cannot change your own role' USING ERRCODE = '42501';
  END IF;

  IF p_new_role = 'standard' AND public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot demote the last active admin' USING ERRCODE = '42501';
  END IF;

  SELECT app_role, updated_at INTO v_target_current_role, v_updated_at
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF v_target_current_role IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_updated_at', v_updated_at)::text;
  END IF;

  PERFORM set_config('app.bypass_columns', 'app_role', true);

  UPDATE public.profiles
  SET app_role   = p_new_role,
      updated_by = v_caller_id
  WHERE id = p_user_id AND deleted_at IS NULL
  RETURNING updated_at INTO v_updated_at;

  PERFORM set_config('app.bypass_columns', '', true);

  IF p_new_role = 'admin' THEN
    v_subject := identity_private.supabase_subject(p_user_id);
    UPDATE auth.users
    SET confirmation_token = '',
        recovery_token = '',
        email_change_token_current = '',
        email_change_token_new = '',
        phone_change_token = '',
        reauthentication_token = ''
    WHERE id = v_subject;
    DELETE FROM auth.one_time_tokens WHERE user_id = v_subject;
  END IF;

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    v_caller_id,
    'user.role_changed',
    'user',
    p_user_id::text,
    jsonb_build_object('app_role', v_target_current_role),
    jsonb_build_object('app_role', p_new_role)
  );

  RETURN json_build_object('id', p_user_id, 'app_role', p_new_role, 'updated_at', v_updated_at);
END;
$function$;
REVOKE ALL ON FUNCTION public.update_user_app_role(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_user_app_role(uuid, text, timestamptz) TO authenticated, service_role;
COMMENT ON FUNCTION public.update_user_app_role(uuid, text, timestamptz) IS 'Changes the app role of a user and writes the audit row itself, because log_audit_event rejects authenticated callers. App admin only. It raises 40001 when the profile changed after the admin loaded it. A new admin starts without pending email links or codes: Supabase Auth checks a link in auth.one_time_tokens and a typed code in auth.users, so both are cleared, the user row first to wait for a code being issued. confirmation_sent_at stays, because clear_unproved_password() reads it.';

DROP FUNCTION public.update_my_profile(text, text, text, text, text, boolean, boolean, boolean, boolean);

-- replaces update_my_profile from 20261224000753_open_an_organization_on_the_first_visit.sql
CREATE FUNCTION public.update_my_profile(p_expected_updated_at timestamptz, p_first_name text DEFAULT NULL, p_last_name text DEFAULT NULL, p_avatar_url text DEFAULT NULL, p_timezone text DEFAULT NULL, p_theme_preference text DEFAULT NULL, p_clear_avatar_url boolean DEFAULT false, p_clear_timezone boolean DEFAULT false)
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
  p_timezone         := NULLIF(TRIM(p_timezone),         '');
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
    'updated_at',              updated_at
  ) INTO v_result;

  RETURN v_result;
END;
$function$;
REVOKE ALL ON FUNCTION public.update_my_profile(timestamptz, text, text, text, text, text, boolean, boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_my_profile(timestamptz, text, text, text, text, text, boolean, boolean) TO authenticated, service_role;
COMMENT ON FUNCTION public.update_my_profile(timestamptz, text, text, text, text, text, boolean, boolean) IS 'Updates the caller''s own profile. It raises 40001 when the profile changed after the caller loaded it.';
