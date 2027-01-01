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
  v_address text := lower(TRIM(p_search));
BEGIN
  PERFORM private.require_admin();

  IF p_sort_by NOT IN ('created_at', 'first_name', 'last_name', 'email', 'app_role', 'is_active')
     OR p_sort_dir NOT IN ('asc', 'desc') THEN
    RAISE EXCEPTION 'Invalid sort: % %', p_sort_by, p_sort_dir USING ERRCODE = '22023';
  END IF;

  RETURN (WITH matching AS (
    SELECT user_id FROM private.find_matching_users(p_search, p_role, p_status)
  ),
  offset_page AS (
    SELECT * FROM private.offset_page((SELECT count(*) FROM matching), p_page, p_page_size)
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
      p.deactivated_at
    FROM matching
    JOIN public.profiles p ON p.id = matching.user_id
    ORDER BY
      lower(p.email) = v_address DESC,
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
    LIMIT (SELECT page_size FROM offset_page)
    OFFSET (SELECT row_offset FROM offset_page)
  )
  SELECT reply || jsonb_build_object(
    'data', (
      SELECT COALESCE(jsonb_agg(to_jsonb(page_rows) || jsonb_build_object(
        'last_sign_in_at', (SELECT last_sign_in_at FROM auth.users WHERE id = private.supabase_subject(page_rows.id)),
        'last_active_at',  (SELECT last_active_at FROM public.user_activity WHERE user_id = page_rows.id)
      )), '[]'::jsonb)
      FROM page_rows
    )
  )
  FROM offset_page);
END;
$$;
COMMENT ON FUNCTION public.get_admin_users(integer, integer, text, text, text, text, text) IS 'SECURITY: last_sign_in_at is the only column of auth.users that this may return.';
GRANT EXECUTE ON FUNCTION public.get_admin_users(integer, integer, text, text, text, text, text) TO authenticated;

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
  v_actor_id       uuid := private.require_admin();
  v_before         public.profiles;
  v_after          public.profiles;
  v_changed_fields text[];
BEGIN
  p_first_name := TRIM(p_first_name);
  p_last_name  := TRIM(p_last_name);

  IF p_first_name IS NOT NULL THEN
    PERFORM private.lock_workspaces_of(p_user_id);
  END IF;
  SELECT * INTO v_before
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR NO KEY UPDATE;

  PERFORM private.require_admin();

  IF v_before.id IS NULL THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_before.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification' USING ERRCODE = '40001';
  END IF;

  UPDATE public.profiles
     SET first_name = COALESCE(p_first_name, first_name),
         last_name  = COALESCE(p_last_name,  last_name),
         avatar_url = CASE
                        WHEN p_clear_avatar THEN NULL
                        ELSE COALESCE(p_avatar_url, avatar_url)
                      END
   WHERE id = p_user_id
   RETURNING * INTO v_after;

  v_changed_fields := array_remove(ARRAY[
    CASE WHEN v_before.first_name IS DISTINCT FROM v_after.first_name THEN 'first_name' END,
    CASE WHEN v_before.last_name  IS DISTINCT FROM v_after.last_name  THEN 'last_name'  END,
    CASE WHEN v_before.avatar_url IS DISTINCT FROM v_after.avatar_url THEN 'avatar_url' END
  ], NULL);
  IF cardinality(v_changed_fields) > 0 THEN
    INSERT INTO public.audit_logs (
      actor_id, action, entity_type, entity_id, after_data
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
EXCEPTION WHEN check_violation THEN
  RAISE EXCEPTION 'Invalid name or photo' USING ERRCODE = '22023';
END;
$$;
COMMENT ON FUNCTION public.admin_update_user_profile(uuid, timestamptz, text, text, text, boolean) IS 'A call with no field must still move updated_at: it claims the profile before a role, email or avatar file is written.';
GRANT EXECUTE ON FUNCTION public.admin_update_user_profile(uuid, timestamptz, text, text, text, boolean) TO authenticated;

CREATE FUNCTION private.lock_active_admins()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM 1 FROM public.profiles
  WHERE id IN (SELECT private.active_admin_ids())
  ORDER BY id
  FOR NO KEY UPDATE;
END;
$$;

CREATE FUNCTION private.clear_login_tokens(p_subject uuid)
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
COMMENT ON FUNCTION private.clear_login_tokens(uuid) IS 'Update auth.users first, to wait for a code being issued, and leave confirmation_sent_at, which clear_unproved_password() reads.';

CREATE FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text, p_expected_updated_at timestamptz)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_caller_id  uuid := (SELECT public.get_my_actor_id());
  v_updated_at timestamptz;
BEGIN
  PERFORM private.require_admin();
  PERFORM pg_advisory_xact_lock(hashtextextended('app_invitations', 0));

  IF p_new_role IS NULL OR p_new_role <> ALL (private.app_roles()) THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: admin, standard', p_new_role
      USING ERRCODE = '22023';
  END IF;

  IF p_user_id = v_caller_id THEN
    RAISE EXCEPTION 'Cannot change your own role' USING ERRCODE = 'ACC03';
  END IF;

  IF p_new_role = 'standard' THEN
    PERFORM private.lock_active_admins();
  END IF;

  SELECT updated_at INTO v_updated_at
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR NO KEY UPDATE;

  PERFORM private.require_admin();

  IF v_updated_at IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification' USING ERRCODE = '40001';
  END IF;

  v_updated_at := private.change_app_role(v_caller_id, p_user_id, p_new_role);

  RETURN json_build_object('id', p_user_id, 'app_role', p_new_role, 'updated_at', v_updated_at);
EXCEPTION WHEN insufficient_privilege OR no_data_found OR SQLSTATE 'ACC03' THEN
  RETURN private.answer_recorded_refusal(SQLSTATE, SQLERRM, 'admin-users.change-role', p_user_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.update_user_app_role(uuid, text, timestamptz) TO authenticated;

CREATE FUNCTION private.promote_to_admin(p_email text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT p.id INTO STRICT v_user_id
  FROM auth.users u
  JOIN public.profiles p ON p.id = private.user_for_supabase_subject(u.id)
  WHERE lower(u.email) = lower(btrim(p_email))
    AND u.id = private.usable_supabase_subject(p.id)
    AND p.app_role = 'standard' AND p.is_active AND p.deleted_at IS NULL
  FOR NO KEY UPDATE OF p;

  PERFORM private.change_app_role(NULL, v_user_id, 'admin');

  RETURN v_user_id;
END;
$$;

CREATE FUNCTION public.deactivate_user(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_subject   uuid;
  v_is_active boolean;
BEGIN
  PERFORM private.require_admin();
  PERFORM private.lock_workspaces_of(p_user_id);
  PERFORM private.lock_active_admins();

  SELECT is_active INTO v_is_active
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR NO KEY UPDATE;

  PERFORM private.require_admin();

  IF v_is_active IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT v_is_active THEN
    RETURN jsonb_build_object('status', 'no_change', 'user_id', p_user_id);
  END IF;
  IF p_user_id = (SELECT public.get_my_actor_id()) THEN
    RAISE EXCEPTION 'Cannot deactivate yourself' USING ERRCODE = 'ACC04';
  END IF;

  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = false,
      deactivated_at  = now(),
      deactivated_by  = (SELECT public.get_my_actor_id()),
      updated_by      = (SELECT public.get_my_actor_id())
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  v_subject := private.supabase_subject(p_user_id);
  PERFORM private.clear_login_tokens(v_subject);
  DELETE FROM auth.sessions WHERE user_id = v_subject;

  INSERT INTO public.audit_logs (
    actor_id, action, entity_type, entity_id, before_data, after_data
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
GRANT EXECUTE ON FUNCTION public.deactivate_user(uuid) TO authenticated;

CREATE FUNCTION public.reactivate_user(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_subject   uuid;
  v_is_active boolean;
BEGIN
  PERFORM private.require_admin();
  PERFORM private.lock_workspaces_of(p_user_id);

  SELECT is_active INTO v_is_active
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR NO KEY UPDATE;

  PERFORM private.require_admin();

  IF v_is_active IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_is_active THEN
    RETURN jsonb_build_object('status', 'no_change', 'user_id', p_user_id);
  END IF;

  v_subject := private.supabase_subject(p_user_id);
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
    actor_id, action, entity_type, entity_id, before_data, after_data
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
GRANT EXECUTE ON FUNCTION public.reactivate_user(uuid) TO authenticated;

CREATE FUNCTION public.close_supabase_login_sessions(p_user_id uuid, p_expected_subject uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_subject uuid := private.supabase_subject(p_user_id);
BEGIN
  PERFORM private.assert_internal_role();
  IF v_subject IS NULL OR v_subject IS DISTINCT FROM p_expected_subject THEN
    RAISE EXCEPTION 'Supabase login changed' USING ERRCODE = '22023';
  END IF;
  UPDATE auth.users SET encrypted_password = '' WHERE id = v_subject;
  UPDATE auth.users
  SET email_change = '',
      email_change_confirm_status = 0
  WHERE id = v_subject;
  PERFORM private.clear_login_tokens(v_subject);
  DELETE FROM auth.identities
  WHERE user_id = v_subject AND provider NOT IN ('email', 'phone');
  DELETE FROM auth.sessions WHERE user_id = v_subject;
END;
$$;
GRANT EXECUTE ON FUNCTION public.close_supabase_login_sessions(uuid, uuid) TO service_role;

CREATE FUNCTION private.find_matching_users(p_search text, p_role text, p_status text)
RETURNS TABLE (user_id uuid)
LANGUAGE plpgsql STABLE ROWS 50 SET search_path = ''
AS $$
DECLARE
  v_pattern text := private.search_pattern(p_search);
BEGIN
  IF p_role IS NOT NULL AND p_role <> ALL (private.app_roles()) THEN
    RAISE EXCEPTION 'Invalid role filter: %. Allowed: admin, standard', p_role
      USING ERRCODE = '22023';
  END IF;

  IF p_status IS NOT NULL AND p_status NOT IN ('active', 'deactivated') THEN
    RAISE EXCEPTION 'Invalid status filter: %. Allowed: active, deactivated', p_status
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT p.id
  FROM public.profiles p
  WHERE p.deleted_at IS NULL
    AND (
      v_pattern IS NULL
      OR p.public_id = TRIM(p_search)
      OR private.person_search_text(p.first_name, p.last_name, p.email) ILIKE v_pattern
    )
    AND (p_role IS NULL OR p.app_role = p_role)
    AND (
      p_status IS NULL
      OR (p_status = 'active' AND p.is_active = true)
      OR (p_status = 'deactivated' AND p.is_active = false)
    );
END;
$$;
COMMENT ON FUNCTION private.find_matching_users(text, text, text) IS 'ROWS 50: with the default estimate of 1,000, a narrow search reads the whole table to join it.';

CREATE FUNCTION public.export_admin_users(
  p_search text DEFAULT '',
  p_role text DEFAULT NULL,
  p_status text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_max_rows  CONSTANT integer := 20000;
  c_max_bytes CONSTANT integer := 10000000;
  v_actor_id  uuid := private.require_admin();
  v_row_count integer;
  v_users     json;
BEGIN
  SELECT count(*), COALESCE(json_agg(json_build_object(
    'first_name',      p.first_name,
    'last_name',       p.last_name,
    'email',           p.email,
    'app_role',        p.app_role,
    'is_active',       p.is_active,
    'last_active_at',  (SELECT ua.last_active_at FROM public.user_activity ua WHERE ua.user_id = p.id),
    'last_sign_in_at', (SELECT au.last_sign_in_at FROM auth.users au
                         WHERE au.id = private.supabase_subject(p.id)),
    'created_at',      p.created_at
  ) ORDER BY p.created_at DESC, p.id), '[]'::json)
  INTO v_row_count, v_users
  FROM (
    SELECT user_id FROM private.find_matching_users(p_search, p_role, p_status) LIMIT c_max_rows + 1
  ) matching
  JOIN public.profiles p ON p.id = matching.user_id;

  IF v_row_count > c_max_rows THEN
    RAISE EXCEPTION 'More than % users match', c_max_rows USING ERRCODE = 'EXP01';
  END IF;
  IF octet_length(v_users::text) > c_max_bytes THEN
    RAISE EXCEPTION 'The matching users take more than % bytes', c_max_bytes USING ERRCODE = 'EXP01';
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, after_data)
  VALUES (v_actor_id, 'user.list_exported', 'user', jsonb_build_object(
    'app_role',  p_role,
    'status',    p_status,
    'row_count', v_row_count
  ));
  RETURN v_users;
END;
$$;
GRANT EXECUTE ON FUNCTION public.export_admin_users(text, text, text) TO authenticated;

CREATE FUNCTION private.change_app_role(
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

  PERFORM set_config('app.bypass_columns', 'app_role,app_role_changed_at', true);
  UPDATE public.profiles SET app_role = p_new_role, app_role_changed_at = clock_timestamp() WHERE id = p_user_id
  RETURNING updated_at INTO v_updated_at;
  PERFORM set_config('app.bypass_columns', '', true);

  IF p_new_role = 'admin' THEN
    PERFORM private.clear_login_tokens(private.supabase_subject(p_user_id));
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (
    p_actor_id,
    'user.role_changed',
    'user',
    p_user_id::text,
    jsonb_build_object('app_role', v_old_role),
    jsonb_strip_nulls(jsonb_build_object('app_role', p_new_role, 'invitation_id', p_invitation_id))
  );

  WITH withdrawn AS (
    UPDATE public.app_invitations SET revoked_at = now()
    WHERE accepted_at IS NULL AND revoked_at IS NULL AND email IN (
      SELECT lower(email) FROM public.profiles WHERE id = p_user_id
      UNION
      SELECT lower(email) FROM auth.users WHERE id = private.supabase_subject(p_user_id)
    )
    RETURNING id, app_role
  )
  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, before_data)
  SELECT p_actor_id, 'app_invitation.withdrawn', 'app_invitation', id::text, jsonb_build_object('app_role', app_role)
  FROM withdrawn;

  RETURN v_updated_at;
END;
$$;
COMMENT ON FUNCTION private.change_app_role(uuid, uuid, text, uuid) IS 'SECURITY: checks no permission. The caller first locks the profile FOR NO KEY UPDATE, then checks the actor. Before a demotion it also calls lock_active_admins(), so two App Admins cannot demote each other.';
