CREATE FUNCTION public.find_matching_users(p_search text, p_role text, p_status text)
RETURNS TABLE (user_id uuid)
LANGUAGE plpgsql STABLE ROWS 50 SET search_path = ''
AS $$
DECLARE
  v_pattern text := public.search_pattern(p_search);
BEGIN
  IF p_role IS NOT NULL AND p_role <> ALL (public.app_roles()) THEN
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
      OR public.person_search_text(p.first_name, p.last_name, p.email) ILIKE v_pattern
    )
    AND (p_role IS NULL OR p.app_role = p_role)
    AND (
      p_status IS NULL
      OR (p_status = 'active' AND p.is_active = true)
      OR (p_status = 'deactivated' AND p.is_active = false)
    );
END;
$$;
COMMENT ON FUNCTION public.find_matching_users(text, text, text) IS 'Internal: the only rule of which Users match the search and filters of the Users page. The list and the export both read it, and both check the caller first. With the default estimate of 1,000 rows, a narrow search reads the whole table to join it.';

-- replaces get_admin_users from 20260101000900_user_administration.sql
CREATE OR REPLACE FUNCTION public.get_admin_users(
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
  PERFORM public.require_admin();

  IF p_sort_by NOT IN ('created_at', 'first_name', 'last_name', 'email', 'app_role', 'is_active') THEN
    p_sort_by := 'created_at';
  END IF;

  IF p_sort_dir NOT IN ('asc', 'desc') THEN
    p_sort_dir := 'desc';
  END IF;

  RETURN (WITH matching AS (
    SELECT user_id FROM public.find_matching_users(p_search, p_role, p_status)
  ),
  offset_page AS (
    SELECT * FROM public.offset_page((SELECT count(*) FROM matching), p_page, p_page_size)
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
      (SELECT au.last_sign_in_at FROM auth.users au
        WHERE au.id = identity_private.supabase_subject(p.id)) AS last_sign_in_at,
      (SELECT ua.last_active_at FROM public.user_activity ua
        WHERE ua.user_id = p.id) AS last_active_at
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
    'data', (SELECT COALESCE(jsonb_agg(to_jsonb(page_rows)), '[]'::jsonb) FROM page_rows)
  )
  FROM offset_page);
END;
$$;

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
  v_actor_id  uuid := public.require_admin();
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
                         WHERE au.id = identity_private.supabase_subject(p.id)),
    'created_at',      p.created_at
  ) ORDER BY p.created_at DESC, p.id), '[]'::json)
  INTO v_row_count, v_users
  FROM (
    SELECT user_id FROM public.find_matching_users(p_search, p_role, p_status) LIMIT c_max_rows + 1
  ) matching
  JOIN public.profiles p ON p.id = matching.user_id;

  IF v_row_count > c_max_rows THEN
    RAISE EXCEPTION 'More than % users match', c_max_rows USING ERRCODE = 'EXP01';
  END IF;
  IF octet_length(v_users::text) > c_max_bytes THEN
    RAISE EXCEPTION 'The matching users take more than % bytes', c_max_bytes USING ERRCODE = 'EXP01';
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, after_data)
  VALUES (v_actor_id, 'user.list_exported', 'user', jsonb_build_object(
    'app_role',  p_role,
    'status',    p_status,
    'row_count', v_row_count
  ));
  RETURN v_users;
END;
$$;
COMMENT ON FUNCTION public.export_admin_users(text, text, text) IS 'SECURITY: last_sign_in_at is the only column of auth.users that may be returned; any other needs a security review. Every User that matches, as one JSON value, because the API cuts rows at 1,000. It writes its audit row itself, without the search text, which can hold a name or an address. Above either limit it raises EXP01 and writes nothing.';
GRANT EXECUTE ON FUNCTION public.export_admin_users(text, text, text) TO authenticated;
