-- replaces upsert_app_setting from 20261222175301_detect_concurrent_admin_edits.sql
CREATE OR REPLACE FUNCTION public.upsert_app_setting(p_key text, p_value jsonb, p_description text DEFAULT NULL::text, p_value_type text DEFAULT 'string'::text, p_is_public boolean DEFAULT false, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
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

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, after_data
  ) VALUES (
    (SELECT auth.uid()),
    'setting.updated',
    'setting',
    v_result.key,
    jsonb_build_object('value', v_result.value, 'isPublic', v_result.is_public)
  );

  RETURN v_result;
END;
$function$;

-- replaces update_notification_flag from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.update_notification_flag(p_key text, p_value boolean)
 RETURNS app_settings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_result public.app_settings;
  v_allowed_keys text[] := ARRAY[
    'email_welcome_enabled'
  ];
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  IF NOT (p_key = ANY (v_allowed_keys)) THEN
    RAISE EXCEPTION 'Unknown notification flag: %', p_key
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.app_settings
     SET value      = to_jsonb(p_value),
         updated_at = now(),
         updated_by = (SELECT auth.uid())
   WHERE key = p_key
     AND deleted_at IS NULL
   RETURNING * INTO v_result;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Notification flag % not found. Run baseline seed.', p_key
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, after_data
  ) VALUES (
    (SELECT auth.uid()),
    'setting.updated',
    'setting',
    v_result.key,
    jsonb_build_object('value', v_result.value)
  );

  RETURN v_result;
END;
$function$;

COMMENT ON FUNCTION public.upsert_app_setting(text, jsonb, text, text, boolean, timestamptz) IS 'Inserts or updates a global app setting and writes the audit row itself, because an admin can call it from the browser. App admin only. With p_expected_updated_at it raises 40001 when the setting changed after the admin loaded it.';
COMMENT ON FUNCTION public.update_notification_flag(text, boolean) IS 'Updates a notification flag and writes the audit row itself, because an admin can call it from the browser. App admin only. Accepts only known keys.';
