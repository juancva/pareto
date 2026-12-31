-- replaces invite_to_app from 20261230234605_invite_to_app.sql
DROP FUNCTION public.invite_to_app(text, text, boolean);

CREATE FUNCTION public.invite_to_app(p_email text, p_app_role text, p_replaces uuid DEFAULT NULL)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_caller_id  uuid := public.lock_app_invitations_as_admin();
  v_email      text := lower(trim(p_email));
  v_code       text := encode(extensions.gen_random_bytes(32), 'hex');
  v_pending    public.app_invitations;
  v_invitation public.app_invitations;
BEGIN
  SELECT * INTO v_pending
  FROM public.app_invitations
  WHERE email = v_email AND accepted_at IS NULL AND revoked_at IS NULL
  FOR UPDATE;
  PERFORM public.require_admin();

  IF public.has_account(v_email) THEN
    RAISE EXCEPTION 'This address already has an account' USING ERRCODE = 'INV06';
  END IF;

  IF p_replaces IS NOT NULL THEN
    IF v_pending.id IS NULL
       OR (v_pending.id <> p_replaces AND v_pending.invited_by IS DISTINCT FROM v_caller_id) THEN
      RAISE EXCEPTION 'This invitation is no longer pending' USING ERRCODE = 'INV10';
    END IF;
  ELSIF public.can_app_invitation_be_used(v_pending) THEN
    RAISE EXCEPTION 'This address already has an invitation' USING ERRCODE = 'INV07';
  END IF;

  PERFORM public.assert_app_invitation_limits(v_email);

  UPDATE public.app_invitations SET revoked_at = now() WHERE id = v_pending.id;

  INSERT INTO public.app_invitations (email, app_role, invited_by, code_hash, expires_at, created_at)
  VALUES (v_email, p_app_role, v_caller_id, sha256(convert_to(v_code, 'UTF8')), now() + interval '7 days', clock_timestamp())
  RETURNING * INTO v_invitation;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, after_data)
  VALUES (v_caller_id, 'app_invitation.created', 'app_invitation', v_invitation.id::text, jsonb_build_object('app_role', p_app_role));

  RETURN json_build_object(
    'id', v_invitation.id,
    'email', v_invitation.email,
    'code', v_code,
    'expires_at', v_invitation.expires_at
  );
EXCEPTION WHEN check_violation OR not_null_violation THEN
  RAISE EXCEPTION 'Invalid email or role' USING ERRCODE = '22023';
END;
$$;
COMMENT ON FUNCTION public.invite_to_app(text, text, uuid) IS 'Creates the invitation of an address without an account and returns the code of its link, once. It never replaces an invitation that still works, unless p_replaces names the one that the caller saw, whether that one still works or not. When another App Admin replaced it meanwhile, it refuses with INV10, or their role would be lost without anyone seeing it. A newer one of the same caller is no surprise: it is also what stays when an email did not go out. It waits for an answer or a withdrawal in progress before it looks, so it never follows an invitation that was already closed, and checks the App Admin again after that wait. The caller may see the code without harm, because accepting needs a session whose confirmed address is the invited one.';
GRANT EXECUTE ON FUNCTION public.invite_to_app(text, text, uuid) TO authenticated;
