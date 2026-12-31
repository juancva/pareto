CREATE FUNCTION identity_private.change_app_role(
  p_actor_id uuid,
  p_user_id uuid,
  p_new_role text,
  p_invitation_id uuid DEFAULT NULL
)
RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_old_role   text;
  v_updated_at timestamptz;
BEGIN
  SELECT app_role, updated_at INTO STRICT v_old_role, v_updated_at
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL;

  IF v_old_role = p_new_role THEN
    RETURN v_updated_at;
  END IF;

  PERFORM set_config('app.bypass_columns', 'app_role', true);
  UPDATE public.profiles SET app_role = p_new_role WHERE id = p_user_id
  RETURNING updated_at INTO v_updated_at;
  PERFORM set_config('app.bypass_columns', '', true);

  IF p_new_role = 'admin' THEN
    PERFORM identity_private.clear_login_tokens(identity_private.supabase_subject(p_user_id));
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data, created_at)
  VALUES (
    p_actor_id,
    'user.role_changed',
    'user',
    p_user_id::text,
    jsonb_build_object('app_role', v_old_role),
    jsonb_strip_nulls(jsonb_build_object('app_role', p_new_role, 'invitation_id', p_invitation_id)),
    clock_timestamp()
  );

  WITH withdrawn AS (
    UPDATE public.app_invitations SET revoked_at = now()
    WHERE accepted_at IS NULL AND revoked_at IS NULL AND email IN (
      SELECT lower(email) FROM public.profiles WHERE id = p_user_id
      UNION
      SELECT lower(email) FROM auth.users WHERE id = identity_private.supabase_subject(p_user_id)
    )
    RETURNING id, app_role
  )
  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data)
  SELECT p_actor_id, 'app_invitation.withdrawn', 'app_invitation', id::text, jsonb_build_object('app_role', app_role)
  FROM withdrawn;

  RETURN v_updated_at;
END;
$$;
COMMENT ON FUNCTION identity_private.change_app_role(uuid, uuid, text, uuid) IS 'SECURITY: checks no permission, and is granted to nobody. Before the call, the caller must lock the profile of the user FOR UPDATE and then check that the actor may give this role and, for a demotion, that is_last_active_admin() is false. It changes the role, cancels the pending email links and codes of a new admin, withdraws the pending invitation to the app of that address, and writes the audit rows in the name of the actor, who is NULL for a database operator. The next migration creates the table of the invitations. It locks the invitation after the profile, like answer_my_app_invitation(). The invitation is only for a role gained by one. The audit row takes the time after every wait, because answer_my_app_invitation() compares it with the time of the send. It returns the updated_at of the profile, and changes nothing when the user already has the role.';

-- replaces update_user_app_role from 20260101000900_user_administration.sql
CREATE OR REPLACE FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text, p_expected_updated_at timestamptz)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_caller_id  uuid := (SELECT public.get_my_actor_id());
  v_updated_at timestamptz;
BEGIN
  PERFORM public.require_admin();
  PERFORM pg_advisory_xact_lock(hashtextextended('app_invitations', 0));

  IF p_new_role IS NULL OR p_new_role <> ALL (public.app_roles()) THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: admin, standard', p_new_role
      USING ERRCODE = '22023';
  END IF;

  IF p_user_id = v_caller_id THEN
    RAISE EXCEPTION 'Cannot change your own role' USING ERRCODE = '42501';
  END IF;

  IF p_new_role = 'standard' AND public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot demote the last active admin' USING ERRCODE = '42501';
  END IF;

  SELECT updated_at INTO v_updated_at
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  PERFORM public.require_admin();

  IF v_updated_at IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification' USING ERRCODE = '40001';
  END IF;

  v_updated_at := identity_private.change_app_role(v_caller_id, p_user_id, p_new_role);

  RETURN json_build_object('id', p_user_id, 'app_role', p_new_role, 'updated_at', v_updated_at);
END;
$$;

-- replaces promote_to_admin from 20260101000900_user_administration.sql
CREATE OR REPLACE FUNCTION identity_private.promote_to_admin(p_email text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT p.id INTO STRICT v_user_id
  FROM auth.users u
  JOIN public.profiles p ON p.id = identity_private.user_for_supabase_subject(u.id)
  WHERE lower(u.email) = lower(btrim(p_email))
    AND u.id = identity_private.usable_supabase_subject(p.id)
    AND p.app_role = 'standard' AND p.is_active AND p.deleted_at IS NULL
  FOR UPDATE OF p;

  PERFORM identity_private.change_app_role(NULL, v_user_id, 'admin');

  RETURN v_user_id;
END;
$$;
