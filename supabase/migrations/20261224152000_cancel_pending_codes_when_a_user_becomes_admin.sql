-- replaces update_user_app_role from 20261222181835_check_version_on_role_change.sql
CREATE OR REPLACE FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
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

  SELECT app_role, updated_at INTO v_target_current_role, v_updated_at
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF v_target_current_role IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_updated_at <> p_expected_updated_at THEN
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
    UPDATE auth.users
    SET confirmation_token = '',
        recovery_token = '',
        email_change_token_current = '',
        email_change_token_new = '',
        phone_change_token = '',
        reauthentication_token = ''
    WHERE id = p_user_id;
    DELETE FROM auth.one_time_tokens WHERE user_id = p_user_id;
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

COMMENT ON FUNCTION public.update_user_app_role(uuid, text, timestamptz) IS 'Changes the app role of a user and writes the audit row itself, because log_audit_event rejects authenticated callers. App admin only. With p_expected_updated_at it raises 40001 when the profile changed after the admin loaded it. A new admin starts without pending email links or codes: Supabase Auth checks a link in auth.one_time_tokens and a typed code in auth.users, so both are cleared, the user row first to wait for a code being issued. confirmation_sent_at stays, because clear_unproved_password() reads it.';
