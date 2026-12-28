CREATE TABLE public.app_settings (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  key         text        NOT NULL UNIQUE,
  value       jsonb       NOT NULL,
  description text,
  value_type  text        NOT NULL DEFAULT 'string' CHECK (value_type IN ('string', 'integer', 'boolean', 'json')),
  is_public   boolean     NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  created_by  uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  deleted_at  timestamptz,
  deleted_by  uuid        REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX idx_app_settings_key_pattern ON public.app_settings (key text_pattern_ops) WHERE deleted_at IS NULL;

CREATE TRIGGER set_audit_user BEFORE INSERT OR UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_audit_user();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY app_settings_select_public ON public.app_settings FOR SELECT TO anon, authenticated
  USING (is_public = true AND deleted_at IS NULL);
CREATE POLICY app_settings_select_admin ON public.app_settings FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()) AND deleted_at IS NULL);
GRANT SELECT (id, key, value, description, value_type, is_public, created_at, updated_at, deleted_at)
  ON public.app_settings TO anon, authenticated;
GRANT ALL ON public.app_settings TO service_role;

INSERT INTO public.app_settings (key, value, description, value_type, is_public)
VALUES
  ('app_name', '"Pareto"', 'Application display name', 'string', true),
  ('postal_address', '""', 'Physical mailing address for email footers (CAN-SPAM compliance). Empty = omit footer address.', 'string', true),
  ('auth_magic_link_enabled', 'true', 'Whether the login page offers magic-link (passwordless) sign-in.', 'boolean', true),
  ('email_welcome_enabled', 'true', 'Whether new users receive the welcome email.', 'boolean', false);

CREATE FUNCTION public.get_public_app_settings()
RETURNS TABLE(key text, value jsonb, description text, value_type text, is_public boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT a.key, a.value, a.description, a.value_type, a.is_public
  FROM public.app_settings a
  WHERE a.is_public = true
    AND a.deleted_at IS NULL
  ORDER BY a.key;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_app_settings() TO PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.get_app_settings()
RETURNS TABLE(
  key text,
  value jsonb,
  description text,
  value_type text,
  is_public boolean,
  updated_at timestamptz
)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT a.key, a.value, a.description, a.value_type, a.is_public, a.updated_at
  FROM public.app_settings a
  WHERE a.deleted_at IS NULL
  ORDER BY a.key;
$$;
COMMENT ON FUNCTION public.get_app_settings() IS 'updated_at is the version to send back to upsert_app_setting.';
GRANT EXECUTE ON FUNCTION public.get_app_settings() TO authenticated, service_role;

CREATE FUNCTION public.upsert_app_setting(
  p_key text,
  p_value jsonb,
  p_description text DEFAULT NULL,
  p_value_type text DEFAULT 'string',
  p_is_public boolean DEFAULT false,
  p_expected_updated_at timestamptz DEFAULT NULL
)
RETURNS public.app_settings
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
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
$$;
COMMENT ON FUNCTION public.upsert_app_setting(text, jsonb, text, text, boolean, timestamptz) IS 'Inserts or updates a global app setting and writes the audit row itself, because an admin can call it from the browser. App admin only. p_expected_updated_at is the date of the setting that the admin loaded; without it the admin saw no setting. A deleted setting counts as none, so it can be written again. Any difference raises 40001, and the lock on the key makes two first saves wait for each other.';
GRANT EXECUTE ON FUNCTION public.upsert_app_setting(text, jsonb, text, text, boolean, timestamptz) TO authenticated, service_role;

CREATE FUNCTION public.get_notification_flags()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_object_agg(key, value)
    INTO v_result
    FROM public.app_settings
   WHERE deleted_at IS NULL
     AND key LIKE 'email\_%' ESCAPE '\';

  RETURN COALESCE(v_result, '{}'::jsonb);
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_notification_flags() TO authenticated, service_role;

CREATE FUNCTION public.get_notification_flag(p_key text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_value jsonb;
BEGIN
  SELECT value
    INTO v_value
    FROM public.app_settings
   WHERE key = p_key
     AND deleted_at IS NULL;

  IF v_value IS NULL THEN
    RETURN true;
  END IF;

  IF jsonb_typeof(v_value) <> 'boolean' THEN
    RAISE WARNING 'Notification flag % is not boolean (got %); defaulting to true',
      p_key, jsonb_typeof(v_value);
    RETURN true;
  END IF;

  RETURN (v_value #>> '{}')::boolean;
END;
$$;
COMMENT ON FUNCTION public.get_notification_flag(text) IS 'A missing key or a value that is not a boolean returns true, so a broken setting does not stop the emails.';
GRANT EXECUTE ON FUNCTION public.get_notification_flag(text) TO service_role;

CREATE FUNCTION public.update_notification_flag(p_key text, p_value boolean)
RETURNS public.app_settings
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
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
         updated_by = (SELECT public.get_my_actor_id())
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
    (SELECT public.get_my_actor_id()),
    'setting.updated',
    'setting',
    v_result.key,
    jsonb_build_object('value', v_result.value)
  );

  RETURN v_result;
END;
$$;
COMMENT ON FUNCTION public.update_notification_flag(text, boolean) IS 'Updates a notification flag and writes the audit row itself, because an admin can call it from the browser. App admin only. Accepts only known keys.';
GRANT EXECUTE ON FUNCTION public.update_notification_flag(text, boolean) TO authenticated, service_role;
