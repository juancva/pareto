CREATE FUNCTION public.get_admin_users(
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 20,
  p_search text DEFAULT '',
  p_role text DEFAULT NULL,
  p_status text DEFAULT NULL,
  p_sort_by text DEFAULT 'created_at',
  p_sort_dir text DEFAULT 'desc'
)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_pattern  text := public.search_pattern(p_search);
  v_total    bigint;
  v_users    json;
  v_max_page int;
BEGIN
  PERFORM public.require_admin();

  IF p_role IS NOT NULL AND p_role NOT IN ('admin', 'standard') THEN
    RAISE EXCEPTION 'Invalid role filter: %. Allowed: admin, standard', p_role
      USING ERRCODE = '22023';
  END IF;

  IF p_status IS NOT NULL AND p_status NOT IN ('active', 'deactivated') THEN
    RAISE EXCEPTION 'Invalid status filter: %. Allowed: active, deactivated', p_status
      USING ERRCODE = '22023';
  END IF;

  IF p_sort_by NOT IN ('created_at', 'first_name', 'last_name', 'email', 'app_role', 'is_active') THEN
    p_sort_by := 'created_at';
  END IF;

  IF p_sort_dir NOT IN ('asc', 'desc') THEN
    p_sort_dir := 'desc';
  END IF;

  p_page      := GREATEST(p_page, 1);
  p_page_size := GREATEST(LEAST(p_page_size, 100), 1);

  WITH matching AS (
    SELECT p.id
    FROM public.profiles p
    WHERE p.deleted_at IS NULL
      AND (
        v_pattern IS NULL
        OR p.public_id = TRIM(p_search)
        OR public.immutable_unaccent(p.first_name) ILIKE v_pattern
        OR public.immutable_unaccent(p.last_name) ILIKE v_pattern
        OR public.immutable_unaccent(p.email) ILIKE v_pattern
      )
      AND (p_role IS NULL OR p.app_role = p_role)
      AND (
        p_status IS NULL
        OR (p_status = 'active' AND p.is_active = true)
        OR (p_status = 'deactivated' AND p.is_active = false)
      )
  ),
  counted AS (
    SELECT
      count(*) AS total,
      LEAST(p_page, GREATEST(CEIL(count(*)::numeric / p_page_size), 1))::int AS page
    FROM matching
  ),
  page_rows AS (
    SELECT
      p.id,
      p.public_id,
      p.email,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.app_role,
      p.is_active,
      p.created_at,
      p.updated_at,
      p.deactivated_at,
      au.last_sign_in_at,
      ua.last_active_at
    FROM matching
    JOIN public.profiles p ON p.id = matching.id
    LEFT JOIN auth.users au ON au.id = identity_private.supabase_subject(p.id)
    LEFT JOIN public.user_activity ua ON ua.user_id = p.id
    ORDER BY
      CASE WHEN p_sort_dir = 'asc' THEN
        CASE p_sort_by WHEN 'created_at' THEN p.created_at END
      END ASC NULLS LAST,
      CASE WHEN p_sort_dir = 'asc' THEN
        CASE p_sort_by
          WHEN 'first_name' THEN p.first_name
          WHEN 'last_name'  THEN p.last_name
          WHEN 'email'      THEN p.email
          WHEN 'app_role'   THEN p.app_role
        END
      END ASC NULLS LAST,
      CASE WHEN p_sort_dir = 'asc' THEN
        CASE p_sort_by WHEN 'is_active' THEN p.is_active END
      END ASC NULLS LAST,
      CASE WHEN p_sort_dir = 'desc' THEN
        CASE p_sort_by WHEN 'created_at' THEN p.created_at END
      END DESC NULLS LAST,
      CASE WHEN p_sort_dir = 'desc' THEN
        CASE p_sort_by
          WHEN 'first_name' THEN p.first_name
          WHEN 'last_name'  THEN p.last_name
          WHEN 'email'      THEN p.email
          WHEN 'app_role'   THEN p.app_role
        END
      END DESC NULLS LAST,
      CASE WHEN p_sort_dir = 'desc' THEN
        CASE p_sort_by WHEN 'is_active' THEN p.is_active END
      END DESC NULLS LAST,
      p.id
    LIMIT p_page_size
    OFFSET (SELECT (page - 1)::bigint * p_page_size FROM counted)
  )
  SELECT
    (SELECT COALESCE(json_agg(row_to_json(page_rows)), '[]'::json) FROM page_rows),
    total,
    page
  INTO v_users, v_total, p_page
  FROM counted;

  v_max_page := GREATEST(CEIL(v_total::numeric / p_page_size), 1)::int;

  RETURN json_build_object(
    'data',        v_users,
    'total',       v_total,
    'page',        p_page,
    'page_size',   p_page_size,
    'total_pages', v_max_page
  );
END;
$$;
COMMENT ON FUNCTION public.get_admin_users(integer, integer, text, text, text, text, text) IS 'SECURITY: last_sign_in_at is the only column of auth.users that may be returned; any other needs a security review. A page past the end returns the last page. updated_at is part of the address of the avatar, so a new photo is not read from a cache.';
GRANT EXECUTE ON FUNCTION public.get_admin_users(integer, integer, text, text, text, text, text) TO authenticated, service_role;

CREATE FUNCTION public.admin_update_user_profile(
  p_user_id uuid,
  p_expected_updated_at timestamptz,
  p_first_name text DEFAULT NULL,
  p_last_name text DEFAULT NULL,
  p_avatar_url text DEFAULT NULL,
  p_clear_avatar boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor_id       uuid;
  v_before         public.profiles;
  v_after          public.profiles;
  v_changed_fields text[];
BEGIN
  PERFORM public.require_admin();

  v_actor_id := public.get_my_actor_id();

  p_first_name := TRIM(p_first_name);
  p_last_name  := TRIM(p_last_name);
  PERFORM public.assert_profile_fields(p_user_id, p_first_name, p_last_name, p_avatar_url);

  SELECT * INTO v_before
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_before.updated_at IS DISTINCT FROM p_expected_updated_at THEN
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
  v_changed_fields := array_remove(ARRAY[
    CASE WHEN v_before.first_name IS DISTINCT FROM v_after.first_name THEN 'first_name' END,
    CASE WHEN v_before.last_name  IS DISTINCT FROM v_after.last_name  THEN 'last_name'  END,
    CASE WHEN v_before.avatar_url IS DISTINCT FROM v_after.avatar_url THEN 'avatar_url' END
  ], NULL);
  IF cardinality(v_changed_fields) > 0 THEN
    INSERT INTO public.audit_logs (
      user_id, action, entity_type, entity_id, after_data
    ) VALUES (
      v_actor_id,
      'user.profile_updated',
      'user',
      p_user_id::text,
      jsonb_build_object('changed_fields', v_changed_fields)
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
$$;
COMMENT ON FUNCTION public.admin_update_user_profile(uuid, timestamptz, text, text, text, boolean) IS 'Admin edits the name or avatar of another user and writes the audit row itself, because log_audit_event rejects authenticated callers. It raises 40001 when the profile changed after the admin loaded it. With no field to change it only moves updated_at, which claims the profile before a role, email or avatar file is written.';
GRANT EXECUTE ON FUNCTION public.admin_update_user_profile(uuid, timestamptz, text, text, text, boolean) TO authenticated, service_role;

CREATE FUNCTION public.is_last_active_admin(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_admins uuid[];
BEGIN
  IF NOT public.is_active_admin(p_user_id) THEN
    RETURN false;
  END IF;

  PERFORM id FROM public.profiles
  WHERE id IN (SELECT public.active_admin_ids())
  ORDER BY id
  FOR UPDATE;

  SELECT array_agg(id) INTO v_admins
  FROM public.active_admin_ids() id
  WHERE identity_private.usable_supabase_subject(id) IS NOT NULL;

  RETURN v_admins IS NOT DISTINCT FROM ARRAY[p_user_id];
END;
$$;
COMMENT ON FUNCTION public.is_last_active_admin(uuid) IS 'Locks the active admins, so that two demotions at once cannot both pass. An admin whose login cannot be used does not count as another one.';
GRANT EXECUTE ON FUNCTION public.is_last_active_admin(uuid) TO service_role;

CREATE FUNCTION identity_private.clear_login_tokens(p_subject uuid)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$
  UPDATE auth.users
  SET confirmation_token = '',
      recovery_token = '',
      email_change_token_current = '',
      email_change_token_new = '',
      phone_change_token = '',
      reauthentication_token = ''
  WHERE id = p_subject;
  DELETE FROM auth.one_time_tokens WHERE user_id = p_subject;
$$;
COMMENT ON FUNCTION identity_private.clear_login_tokens(uuid) IS 'Cancels the pending email links and codes of a login. Supabase Auth checks a link in auth.one_time_tokens and a typed code in auth.users, so both are cleared, the user row first to wait for a code being issued. confirmation_sent_at stays, because clear_unproved_password() reads it.';

CREATE FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text, p_expected_updated_at timestamptz)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_subject uuid;
  v_caller_id           uuid := (SELECT public.get_my_actor_id());
  v_target_current_role text;
  v_updated_at          timestamptz;
BEGIN
  PERFORM public.require_admin();

  IF p_new_role IS NULL OR p_new_role NOT IN ('admin', 'standard') THEN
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

  PERFORM public.require_admin();

  IF v_target_current_role IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_updated_at', v_updated_at)::text;
  END IF;

  IF v_target_current_role = p_new_role THEN
    RETURN json_build_object('id', p_user_id, 'app_role', p_new_role, 'updated_at', v_updated_at);
  END IF;

  PERFORM set_config('app.bypass_columns', 'app_role', true);

  UPDATE public.profiles
  SET app_role   = p_new_role,
      updated_by = v_caller_id
  WHERE id = p_user_id AND deleted_at IS NULL
  RETURNING updated_at INTO v_updated_at;

  PERFORM set_config('app.bypass_columns', '', true);

  IF p_new_role = 'admin' THEN
    v_subject := identity_private.supabase_subject(p_user_id);
    PERFORM identity_private.clear_login_tokens(v_subject);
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
$$;
COMMENT ON FUNCTION public.update_user_app_role(uuid, text, timestamptz) IS 'Changes the app role of a user and writes the audit row itself, because log_audit_event rejects authenticated callers. App admin only. It raises 40001 when the profile changed after the admin loaded it. A new admin starts without pending email links or codes. The role that the user already has changes nothing.';
GRANT EXECUTE ON FUNCTION public.update_user_app_role(uuid, text, timestamptz) TO authenticated, service_role;

CREATE FUNCTION identity_private.promote_to_admin(p_email text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_subject uuid;
  v_user_id uuid;
BEGIN
  SELECT u.id, p.id INTO STRICT v_subject, v_user_id
  FROM auth.users u
  JOIN public.profiles p ON p.id = identity_private.user_for_supabase_subject(u.id)
  WHERE lower(u.email) = lower(btrim(p_email))
    AND u.id = identity_private.usable_supabase_subject(p.id)
    AND p.app_role = 'standard' AND p.is_active AND p.deleted_at IS NULL
  FOR UPDATE OF p;

  PERFORM set_config('app.bypass_columns', 'app_role', true);
  UPDATE public.profiles SET app_role = 'admin' WHERE id = v_user_id;
  PERFORM set_config('app.bypass_columns', '', true);

  PERFORM identity_private.clear_login_tokens(v_subject);

  INSERT INTO public.audit_logs (action, entity_type, entity_id, before_data, after_data)
  VALUES ('user.role_changed', 'user', v_user_id::text, '{"app_role": "standard"}', '{"app_role": "admin"}');

  RETURN v_user_id;
END;
$$;
COMMENT ON FUNCTION identity_private.promote_to_admin(text) IS 'Database operator only: makes the first App Admin of a project. The login must be confirmed and usable, and its account standard. It raises when no account or more than one matches.';

CREATE FUNCTION public.deactivate_user(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_subject       uuid;
  v_is_active     boolean;
  v_is_last_admin boolean;
BEGIN
  PERFORM public.require_admin();
  PERFORM public.lock_organizations_of(p_user_id);
  v_is_last_admin := public.is_last_active_admin(p_user_id);

  SELECT is_active INTO v_is_active
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  PERFORM public.require_admin();

  IF v_is_active IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT v_is_active THEN
    RETURN jsonb_build_object('status', 'no_change', 'user_id', p_user_id);
  END IF;
  IF v_is_last_admin THEN
    RAISE EXCEPTION 'Cannot deactivate the last active admin' USING ERRCODE = '42501';
  END IF;
  IF p_user_id = (SELECT public.get_my_actor_id()) THEN
    RAISE EXCEPTION 'Cannot deactivate yourself' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = false,
      deactivated_at  = now(),
      deactivated_by  = (SELECT public.get_my_actor_id()),
      updated_by      = (SELECT public.get_my_actor_id())
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  v_subject := identity_private.supabase_subject(p_user_id);
  PERFORM identity_private.clear_login_tokens(v_subject);
  DELETE FROM auth.sessions WHERE user_id = v_subject;

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    (SELECT public.get_my_actor_id()),
    'user.deactivated',
    'user',
    p_user_id::text,
    jsonb_build_object('is_active', true),
    jsonb_build_object('is_active', false)
  );

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;
COMMENT ON FUNCTION public.deactivate_user(uuid) IS 'Pauses the app account and cancels its current Supabase sessions and outstanding codes. Reactivation requires a new session.';
GRANT EXECUTE ON FUNCTION public.deactivate_user(uuid) TO authenticated, service_role;

CREATE FUNCTION public.reactivate_user(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_subject   uuid;
  v_is_active boolean;
BEGIN
  PERFORM public.require_admin();
  PERFORM public.lock_organizations_of(p_user_id);

  SELECT is_active INTO v_is_active
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  PERFORM public.require_admin();

  IF v_is_active IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_is_active THEN
    RETURN jsonb_build_object('status', 'no_change', 'user_id', p_user_id);
  END IF;

  v_subject := identity_private.supabase_subject(p_user_id);
  PERFORM id FROM auth.users WHERE id = v_subject FOR UPDATE;
  DELETE FROM auth.sessions WHERE user_id = v_subject;

  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = true,
      deactivated_at  = NULL,
      deactivated_by  = NULL,
      updated_by      = (SELECT public.get_my_actor_id())
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    (SELECT public.get_my_actor_id()),
    'user.reactivated',
    'user',
    p_user_id::text,
    jsonb_build_object('is_active', false),
    jsonb_build_object('is_active', true)
  );

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.reactivate_user(uuid) TO authenticated, service_role;

CREATE FUNCTION public.close_supabase_login_sessions(p_user_id uuid, p_expected_subject uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_subject uuid := identity_private.supabase_subject(p_user_id);
BEGIN
  PERFORM public.assert_internal_role();
  IF v_subject IS NULL OR v_subject IS DISTINCT FROM p_expected_subject THEN
    RAISE EXCEPTION 'Supabase login changed' USING ERRCODE = '22023';
  END IF;
  UPDATE auth.users SET encrypted_password = '' WHERE id = v_subject;
  UPDATE auth.users
  SET email_change = '',
      email_change_confirm_status = 0
  WHERE id = v_subject;
  PERFORM identity_private.clear_login_tokens(v_subject);
  DELETE FROM auth.identities
  WHERE user_id = v_subject AND provider NOT IN ('email', 'phone');
  DELETE FROM auth.sessions WHERE user_id = v_subject;
END;
$$;
COMMENT ON FUNCTION public.close_supabase_login_sessions(uuid, uuid) IS 'Revokes credentials after an administrator changes the address on the expected Supabase subject.';
GRANT EXECUTE ON FUNCTION public.close_supabase_login_sessions(uuid, uuid) TO service_role;
