-- ============================================================
-- 1. update_user_app_role(p_user_id, p_new_role) : admin changes a user's app_role
-- Consumer: components/admin/admin-users-table.tsx via lib/hooks/use-admin-users.ts
-- Depends on: 20260329014925_admin_rpcs.sql (is_admin, is_last_active_admin, protect_profile_fields)
-- Risk: SAFE (additive, new function + replace existing)
-- ============================================================

CREATE OR REPLACE FUNCTION public.update_user_app_role(
  p_user_id  uuid,
  p_new_role text
)
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  -- Admin guard
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  -- Validate role value
  IF p_new_role NOT IN ('admin', 'standard') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: admin, standard', p_new_role
      USING ERRCODE = '22023';
  END IF;

  -- Self-role-change prevention
  IF p_user_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Cannot change your own role'
      USING ERRCODE = '42501';
  END IF;

  -- Last-admin guard: cannot demote the last admin to standard
  IF p_new_role = 'standard' AND public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot demote the last active admin'
      USING ERRCODE = '42501';
  END IF;

  -- Bypass protect_profile_fields() trigger for app_role change
  -- set_config(..., true) is transaction-local: rolls back on exception
  PERFORM set_config('role', 'service_role', true);

  UPDATE public.profiles
  SET app_role   = p_new_role,
      updated_by = (SELECT auth.uid())
  WHERE id = p_user_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    PERFORM set_config('role', 'authenticated', true);
    RAISE EXCEPTION 'User not found'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM set_config('role', 'authenticated', true);

  RETURN json_build_object('id', p_user_id, 'app_role', p_new_role);
END;
$$;

COMMENT ON FUNCTION public.update_user_app_role(uuid, text) IS
  'Admin changes a user app_role. Blocks self-change and last-admin demotion. SECURITY DEFINER with set_config bypass for app_role.';

REVOKE ALL ON FUNCTION public.update_user_app_role(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_user_app_role(uuid, text) TO authenticated;

-- ============================================================
-- 2. get_admin_users: add avatar_url to SELECT
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_admin_users(
  p_page      int  DEFAULT 1,
  p_page_size int  DEFAULT 20,
  p_search    text DEFAULT '',
  p_role      text DEFAULT NULL,
  p_status    text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_safe_search text;
  v_total       bigint;
  v_users       json;
  v_max_page    int;
BEGIN
  -- Admin guard
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  -- Validate filter values
  IF p_role IS NOT NULL AND p_role NOT IN ('admin', 'standard') THEN
    RAISE EXCEPTION 'Invalid role filter: %. Allowed: admin, standard', p_role
      USING ERRCODE = '22023';
  END IF;

  IF p_status IS NOT NULL AND p_status NOT IN ('active', 'deactivated') THEN
    RAISE EXCEPTION 'Invalid status filter: %. Allowed: active, deactivated', p_status
      USING ERRCODE = '22023';
  END IF;

  -- Clamp pagination params
  p_page      := GREATEST(p_page, 1);
  p_page_size := GREATEST(LEAST(p_page_size, 100), 1);

  -- Escape ILIKE wildcards
  v_safe_search := TRIM(COALESCE(p_search, ''));
  v_safe_search := replace(replace(replace(v_safe_search, '\', '\\'), '%', '\%'), '_', '\_');

  -- Single query with COUNT(*) OVER() for total count
  SELECT
    COALESCE(json_agg(row_to_json(u) ORDER BY u.created_at DESC), '[]'::json),
    COALESCE(max(u.total_count), 0)
  INTO v_users, v_total
  FROM (
    SELECT
      p.id,
      p.email,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.app_role,
      p.org_role,
      p.is_active,
      p.created_at,
      p.deactivated_at,
      COUNT(*) OVER() AS total_count
    FROM public.profiles p
    WHERE p.deleted_at IS NULL
      -- Search filter
      AND (
        v_safe_search = '' OR (
          p.first_name ILIKE '%' || v_safe_search || '%'
          OR p.last_name ILIKE '%' || v_safe_search || '%'
          OR p.email ILIKE '%' || v_safe_search || '%'
        )
      )
      -- Role filter
      AND (p_role IS NULL OR p.app_role = p_role)
      -- Status filter
      AND (
        p_status IS NULL
        OR (p_status = 'active' AND p.is_active = true)
        OR (p_status = 'deactivated' AND p.is_active = false)
      )
    ORDER BY p.created_at DESC
    LIMIT p_page_size
    OFFSET (p_page - 1) * p_page_size
  ) u;

  -- Calculate max page
  v_max_page := GREATEST(CEIL(v_total::numeric / p_page_size), 1)::int;

  RETURN json_build_object(
    'users', v_users,
    'total', v_total,
    'page',  LEAST(p_page, v_max_page),
    'pages', v_max_page
  );
END;
$$;

COMMENT ON FUNCTION public.get_admin_users(int, int, text, text, text) IS
  'Paginated user listing for app admins. Supports search, role, and status filters. Includes avatar_url. SECURITY DEFINER to read all profiles.';

REVOKE ALL ON FUNCTION public.get_admin_users(int, int, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_users(int, int, text, text, text) TO authenticated;
