DROP FUNCTION public.update_user_app_role(uuid, text);

-- replaces update_user_app_role from 20261222175301_detect_concurrent_admin_edits.sql
CREATE FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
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

COMMENT ON FUNCTION public.update_user_app_role(uuid, text, timestamptz) IS 'Changes the app role of a user and writes the audit row itself, because log_audit_event rejects authenticated callers. App admin only. With p_expected_updated_at it raises 40001 when the profile changed after the admin loaded it.';
