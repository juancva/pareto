-- replaces upsert_app_setting from 20261227035001_resolve_the_app_actor.sql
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

  IF p_key LIKE 'public\_id\_%' THEN
    RAISE EXCEPTION 'Only a database operator changes this setting'
      USING ERRCODE = '42501';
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

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('app_settings:' || p_key, 0));

  SELECT updated_at INTO v_current_updated_at
  FROM public.app_settings
  WHERE key = p_key AND deleted_at IS NULL
  FOR UPDATE;

  IF v_current_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_updated_at', v_current_updated_at)::text;
  END IF;

  INSERT INTO public.app_settings (key, value, description, value_type, is_public, created_by, updated_by)
  VALUES (p_key, p_value, p_description, p_value_type, p_is_public, (SELECT public.get_my_actor_id()), (SELECT public.get_my_actor_id()))
  ON CONFLICT (key)
  DO UPDATE SET
    value       = EXCLUDED.value,
    description = COALESCE(EXCLUDED.description, app_settings.description),
    value_type  = EXCLUDED.value_type,
    is_public   = EXCLUDED.is_public,
    updated_at  = now(),
    updated_by  = (SELECT public.get_my_actor_id()),
    deleted_at  = NULL,
    deleted_by  = NULL
  RETURNING * INTO v_result;

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, after_data
  ) VALUES (
    (SELECT public.get_my_actor_id()),
    'setting.updated',
    'setting',
    v_result.key,
    jsonb_build_object('value', v_result.value, 'isPublic', v_result.is_public)
  );

  RETURN v_result;
END;
$function$;

CREATE FUNCTION identity_private.set_public_id_output(p_output text)
RETURNS void
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  IF p_output IS NULL OR p_output NOT IN ('prefixed_uuid', 'uuid') THEN
    RAISE EXCEPTION 'The public ID output must be prefixed_uuid or uuid'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.app_settings AS setting (key, value, value_type, description, is_public)
  VALUES (
    'public_id_output', pg_catalog.to_jsonb(p_output), 'string',
    'Format of the User and Organization IDs that the app writes. Only identity_private.set_public_id_output changes it.',
    true
  )
  ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value, value_type = EXCLUDED.value_type, description = EXCLUDED.description,
      is_public = true, deleted_at = NULL, deleted_by = NULL
  WHERE setting.value IS DISTINCT FROM EXCLUDED.value OR NOT setting.is_public OR setting.deleted_at IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION identity_private.set_public_id_output(text) FROM PUBLIC, anon, authenticated, service_role;
