DROP FUNCTION public.admin_update_user_profile(uuid, text, text, text, boolean);

-- replaces admin_update_user_profile from 20260612024824_squashed_baseline.sql
CREATE FUNCTION public.admin_update_user_profile(p_user_id uuid, p_first_name text DEFAULT NULL::text, p_last_name text DEFAULT NULL::text, p_avatar_url text DEFAULT NULL::text, p_clear_avatar boolean DEFAULT false, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor_id    uuid;
  v_before      public.profiles;
  v_after       public.profiles;
  v_before_data jsonb;
  v_after_data  jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_actor_id := auth.uid();

  SELECT * INTO v_before
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_before.updated_at <> p_expected_updated_at THEN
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
  v_before_data := '{}'::jsonb;
  v_after_data  := '{}'::jsonb;

  IF v_before.first_name IS DISTINCT FROM v_after.first_name THEN
    v_before_data := v_before_data || jsonb_build_object('first_name', v_before.first_name);
    v_after_data  := v_after_data  || jsonb_build_object('first_name', v_after.first_name);
  END IF;

  IF v_before.last_name IS DISTINCT FROM v_after.last_name THEN
    v_before_data := v_before_data || jsonb_build_object('last_name', v_before.last_name);
    v_after_data  := v_after_data  || jsonb_build_object('last_name', v_after.last_name);
  END IF;

  IF v_before.avatar_url IS DISTINCT FROM v_after.avatar_url THEN
    v_before_data := v_before_data || jsonb_build_object('avatar_url', v_before.avatar_url);
    v_after_data  := v_after_data  || jsonb_build_object('avatar_url', v_after.avatar_url);
  END IF;
  IF v_after_data <> '{}'::jsonb THEN
    INSERT INTO public.audit_logs (
      user_id, action, entity_type, entity_id, before_data, after_data
    ) VALUES (
      v_actor_id,
      'user.profile_updated',
      'user',
      p_user_id::text,
      v_before_data,
      v_after_data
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

REVOKE ALL ON FUNCTION public.admin_update_user_profile(uuid, text, text, text, boolean, timestamptz) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_update_user_profile(uuid, text, text, text, boolean, timestamptz) TO authenticated, service_role;

COMMENT ON FUNCTION public.admin_update_user_profile(uuid, text, text, text, boolean, timestamptz) IS 'Admin edits the name or avatar of another user and writes the audit row itself, because log_audit_event rejects authenticated callers. With p_expected_updated_at it raises 40001 when the profile changed after the admin loaded it. With no field to change it only moves updated_at, which claims the profile before a role, email or avatar file is written.';

-- replaces update_user_app_role from 20261222045500_close_permission_and_retention_gaps.sql
CREATE OR REPLACE FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id           uuid := (SELECT auth.uid());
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
  SELECT app_role INTO v_target_current_role
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF v_target_current_role IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;
  PERFORM set_config('app.bypass_columns', 'app_role', true);

  UPDATE public.profiles
  SET app_role   = p_new_role,
      updated_by = v_caller_id
  WHERE id = p_user_id AND deleted_at IS NULL
  RETURNING updated_at INTO v_updated_at;

  PERFORM set_config('app.bypass_columns', '', true);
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

DROP FUNCTION public.upsert_app_setting(text, jsonb, text, text, boolean);

-- replaces upsert_app_setting from 20260612024824_squashed_baseline.sql
CREATE FUNCTION public.upsert_app_setting(p_key text, p_value jsonb, p_description text DEFAULT NULL::text, p_value_type text DEFAULT 'string'::text, p_is_public boolean DEFAULT false, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS app_settings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_result public.app_settings;
  v_json_type text;
  v_current_updated_at timestamptz;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  IF p_key !~ '^[a-z][a-z0-9_]{1,63}$' THEN
    RAISE EXCEPTION 'Invalid setting key: must be 2-64 lowercase alphanumeric chars starting with a letter'
      USING ERRCODE = '22023';
  END IF;
  v_json_type := jsonb_typeof(p_value);
  CASE p_value_type
    WHEN 'string' THEN
      IF v_json_type != 'string' THEN
        RAISE EXCEPTION 'value must be a JSON string for value_type=string'
          USING ERRCODE = '22023';
      END IF;
    WHEN 'integer' THEN
      IF v_json_type != 'number' THEN
        RAISE EXCEPTION 'value must be a JSON number for value_type=integer'
          USING ERRCODE = '22023';
      END IF;
    WHEN 'boolean' THEN
      IF v_json_type != 'boolean' THEN
        RAISE EXCEPTION 'value must be a JSON boolean for value_type=boolean'
          USING ERRCODE = '22023';
      END IF;
    WHEN 'json' THEN
      NULL;
    ELSE
      RAISE EXCEPTION 'Invalid value_type: must be string, integer, boolean, or json'
        USING ERRCODE = '22023';
  END CASE;

  SELECT updated_at INTO v_current_updated_at
  FROM public.app_settings
  WHERE key = p_key
  FOR UPDATE;

  IF v_current_updated_at <> p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_updated_at', v_current_updated_at)::text;
  END IF;

  INSERT INTO public.app_settings (key, value, description, value_type, is_public, created_by, updated_by)
  VALUES (p_key, p_value, p_description, p_value_type, p_is_public, (SELECT auth.uid()), (SELECT auth.uid()))
  ON CONFLICT (key)
  DO UPDATE SET
    value       = EXCLUDED.value,
    description = COALESCE(EXCLUDED.description, app_settings.description),
    value_type  = EXCLUDED.value_type,
    is_public   = EXCLUDED.is_public,
    updated_at  = now(),
    updated_by  = (SELECT auth.uid()),
    deleted_at  = NULL,
    deleted_by  = NULL
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.upsert_app_setting(text, jsonb, text, text, boolean, timestamptz) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.upsert_app_setting(text, jsonb, text, text, boolean, timestamptz) TO authenticated, service_role;

COMMENT ON FUNCTION public.upsert_app_setting(text, jsonb, text, text, boolean, timestamptz) IS 'Inserts or updates a global app setting. App admin only. With p_expected_updated_at it raises 40001 when the setting changed after the admin loaded it.';

DROP FUNCTION public.get_app_settings();

-- replaces get_app_settings from 20260612024824_squashed_baseline.sql
CREATE FUNCTION public.get_app_settings()
 RETURNS TABLE(key text, value jsonb, description text, value_type text, is_public boolean, updated_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $function$
  SELECT a.key, a.value, a.description, a.value_type, a.is_public, a.updated_at
  FROM public.app_settings a
  WHERE a.deleted_at IS NULL
  ORDER BY a.key;
$function$;

REVOKE ALL ON FUNCTION public.get_app_settings() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_app_settings() TO authenticated, service_role;

COMMENT ON FUNCTION public.get_app_settings() IS 'Returns all global app settings with explicit columns. updated_at is the version to send back to upsert_app_setting.';
