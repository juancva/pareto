-- replaces deactivate_user from 20261223180000_let_a_person_belong_to_several_organizations.sql
CREATE OR REPLACE FUNCTION public.deactivate_user(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_current_state record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  PERFORM public.lock_organizations_of(p_user_id);
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  SELECT id, is_active
  INTO v_current_state
  FROM public.profiles
  WHERE id = p_user_id
    AND deleted_at IS NULL;

  IF v_current_state.id IS NULL THEN
    RAISE EXCEPTION 'User not found'
      USING ERRCODE = '42501';
  END IF;

  IF v_current_state.is_active = false THEN
    RETURN jsonb_build_object('status', 'no_change', 'user_id', p_user_id);
  END IF;

  IF public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot deactivate the last active admin'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Cannot deactivate yourself. Use account settings instead.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = false,
      deactivated_at  = now(),
      deactivated_by  = (SELECT auth.uid()),
      updated_by      = (SELECT auth.uid())
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  UPDATE auth.users
  SET confirmation_token = '',
      recovery_token = '',
      email_change_token_current = '',
      email_change_token_new = '',
      phone_change_token = '',
      reauthentication_token = ''
  WHERE id = p_user_id;
  DELETE FROM auth.one_time_tokens WHERE user_id = p_user_id;
  DELETE FROM auth.sessions WHERE user_id = p_user_id;

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    (SELECT auth.uid()),
    'user.deactivated',
    'user',
    p_user_id::text,
    jsonb_build_object('is_active', true),
    jsonb_build_object('is_active', false)
  );

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$function$;

COMMENT ON FUNCTION public.deactivate_user(uuid) IS 'Idempotent deactivate; returns {status, user_id}. Check order: admin, exists, no_change, last_admin, self, update. Narrow bypass for is_active,deactivated_at,deactivated_by per security-definer-trigger-bypass standard. Cancels the email links and codes the user has not used and ends every session, so reactivating does not bring them back: Supabase Auth checks a link in auth.one_time_tokens and a typed code in auth.users, so both are cleared, the user row first to wait for a code being issued. It does not call close_user_sessions, which refuses a signed-in caller. An access token already issued stays valid until it expires. The audit row (user.deactivated) is inserted in the same transaction, so a failure undoes everything.';
