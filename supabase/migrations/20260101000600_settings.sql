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
  deleted_by  uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT app_settings_value_matches_type CHECK (
    value_type = 'json' OR jsonb_typeof(value) = CASE value_type WHEN 'integer' THEN 'number' ELSE value_type END
  ),
  CONSTRAINT app_settings_app_name_length CHECK (key <> 'app_name' OR length(btrim(value #>> '{}')) BETWEEN 1 AND 100)
);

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
GRANT EXECUTE ON FUNCTION public.get_public_app_settings() TO anon, authenticated, service_role;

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
COMMENT ON FUNCTION public.get_app_settings() IS 'updated_at is the version to send back to update_app_setting.';
GRANT EXECUTE ON FUNCTION public.get_app_settings() TO authenticated, service_role;

CREATE FUNCTION public.update_app_setting(p_key text, p_value jsonb, p_expected_updated_at timestamptz)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor_id uuid := public.require_admin();
  v_before   public.app_settings;
BEGIN
  SELECT * INTO v_before
  FROM public.app_settings
  WHERE key = p_key AND deleted_at IS NULL
  FOR UPDATE;

  IF v_before.id IS NULL THEN
    RAISE EXCEPTION 'Setting not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_before.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_updated_at', v_before.updated_at)::text;
  END IF;

  UPDATE public.app_settings SET value = p_value WHERE id = v_before.id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (
    v_actor_id, 'setting.updated', 'setting', p_key,
    jsonb_build_object('value', v_before.value), jsonb_build_object('value', p_value)
  );
EXCEPTION WHEN check_violation OR not_null_violation THEN
  RAISE EXCEPTION 'Invalid value for the setting %', p_key USING ERRCODE = '22023';
END;
$$;
COMMENT ON FUNCTION public.update_app_setting(text, jsonb, timestamptz) IS 'Changes the value of a setting that a migration created, and writes the audit row itself, because an admin can call it from the browser. Its type and who can read it never change here. App admin only. It raises 40001 when the setting changed after the admin loaded it.';
GRANT EXECUTE ON FUNCTION public.update_app_setting(text, jsonb, timestamptz) TO authenticated, service_role;

CREATE FUNCTION public.get_notification_flag(p_key text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT value::boolean FROM public.app_settings WHERE key = p_key AND value_type = 'boolean' AND deleted_at IS NULL),
    true
  )
$$;
COMMENT ON FUNCTION public.get_notification_flag(text) IS 'A setting that does not exist or is not a boolean returns true, so it does not stop the emails.';
GRANT EXECUTE ON FUNCTION public.get_notification_flag(text) TO service_role;
