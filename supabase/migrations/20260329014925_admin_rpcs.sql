-- ============================================================
-- Admin RPCs: self-deactivation, admin user management, admin user listing
-- All mutation RPCs are SECURITY DEFINER with set_config bypass
-- to modify is_active through the protect_profile_fields() trigger.
-- set_config bypass is wrapped in BEGIN...EXCEPTION to ensure role
-- restoration even if the UPDATE fails.
-- Risk: SAFE (additive, functions only)
-- Depends on: 20260328174637_simplify_roles.sql (is_admin, protect_profile_fields)
-- ============================================================

-- ============================================================
-- 0. is_last_active_admin(p_user_id) : helper for last-admin guard
-- Used by deactivate_my_account() and deactivate_user() to DRY
-- the admin counting logic. Uses FOR UPDATE to prevent TOCTOU race.
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_last_active_admin(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  -- Only relevant if the target user is an admin
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id AND app_role = 'admin' AND deleted_at IS NULL
  ) THEN
    RETURN false;
  END IF;

  -- FOR UPDATE locks rows to prevent TOCTOU race between check and update
  RETURN (
    SELECT count(*)
    FROM public.profiles
    WHERE app_role = 'admin'
      AND is_active = true
      AND deleted_at IS NULL
    FOR UPDATE
  ) <= 1;
END;
$$;

COMMENT ON FUNCTION public.is_last_active_admin(uuid) IS
  'Returns true if the given user is an admin and is the last active admin. Uses FOR UPDATE to prevent TOCTOU race.';

REVOKE ALL ON FUNCTION public.is_last_active_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_last_active_admin(uuid) TO authenticated;

-- ============================================================
-- 1. deactivate_my_account() : self-deactivation
-- Consumer: account settings page (danger-zone.tsx)
-- ============================================================
CREATE OR REPLACE FUNCTION public.deactivate_my_account()
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_uid uuid;
BEGIN
  -- Auth guard
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  -- Last-admin guard
  IF public.is_last_active_admin(v_uid) THEN
    RAISE EXCEPTION 'Cannot deactivate: you are the last active admin'
      USING ERRCODE = '42501';
  END IF;

  -- Bypass protect_profile_fields() trigger for is_active change
  BEGIN
    PERFORM set_config('role', 'service_role', true);

    UPDATE public.profiles
    SET is_active       = false,
        deactivated_at  = now(),
        deactivated_by  = v_uid,
        updated_by      = v_uid
    WHERE id = v_uid
      AND is_active = true
      AND deleted_at IS NULL;

    PERFORM set_config('role', 'authenticated', true);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('role', 'authenticated', true);
    RAISE;
  END;
END;
$$;

COMMENT ON FUNCTION public.deactivate_my_account() IS
  'Self-deactivates the current user account. Blocks if caller is the last active admin. SECURITY DEFINER with set_config bypass for is_active.';

REVOKE ALL ON FUNCTION public.deactivate_my_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.deactivate_my_account() TO authenticated;

-- ============================================================
-- 2. deactivate_user(p_user_id) : admin deactivates another user
-- Consumer: admin user management page
-- ============================================================
CREATE OR REPLACE FUNCTION public.deactivate_user(p_user_id uuid)
RETURNS void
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

  -- Self-deactivation guard
  IF p_user_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Cannot deactivate yourself. Use account settings instead.'
      USING ERRCODE = '42501';
  END IF;

  -- Last-admin guard
  IF public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot deactivate the last active admin'
      USING ERRCODE = '42501';
  END IF;

  -- Bypass protect_profile_fields() trigger for is_active change
  BEGIN
    PERFORM set_config('role', 'service_role', true);

    UPDATE public.profiles
    SET is_active       = false,
        deactivated_at  = now(),
        deactivated_by  = (SELECT auth.uid()),
        updated_by      = (SELECT auth.uid())
    WHERE id = p_user_id
      AND is_active = true
      AND deleted_at IS NULL;

    IF NOT FOUND THEN
      PERFORM set_config('role', 'authenticated', true);
      RAISE EXCEPTION 'User not found or already deactivated'
        USING ERRCODE = 'P0002';
    END IF;

    PERFORM set_config('role', 'authenticated', true);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('role', 'authenticated', true);
    RAISE;
  END;
END;
$$;

COMMENT ON FUNCTION public.deactivate_user(uuid) IS
  'Admin deactivates a user. Blocks self-deactivation and last-admin removal. SECURITY DEFINER with set_config bypass for is_active.';

REVOKE ALL ON FUNCTION public.deactivate_user(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.deactivate_user(uuid) TO authenticated;

-- ============================================================
-- 3. reactivate_user(p_user_id) : admin reactivates a deactivated user
-- Consumer: admin user management page
-- ============================================================
CREATE OR REPLACE FUNCTION public.reactivate_user(p_user_id uuid)
RETURNS void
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

  -- Bypass protect_profile_fields() trigger for is_active change
  BEGIN
    PERFORM set_config('role', 'service_role', true);

    UPDATE public.profiles
    SET is_active       = true,
        deactivated_at  = NULL,
        deactivated_by  = NULL,
        updated_by      = (SELECT auth.uid())
    WHERE id = p_user_id
      AND is_active = false
      AND deleted_at IS NULL;

    IF NOT FOUND THEN
      PERFORM set_config('role', 'authenticated', true);
      RAISE EXCEPTION 'User not found or already active'
        USING ERRCODE = 'P0002';
    END IF;

    PERFORM set_config('role', 'authenticated', true);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('role', 'authenticated', true);
    RAISE;
  END;
END;
$$;

COMMENT ON FUNCTION public.reactivate_user(uuid) IS
  'Admin reactivates a deactivated user. Clears deactivated_at and deactivated_by. SECURITY DEFINER with set_config bypass for is_active.';

REVOKE ALL ON FUNCTION public.reactivate_user(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reactivate_user(uuid) TO authenticated;

-- ============================================================
-- 4. get_admin_users() : paginated user listing for admins
-- Consumer: admin user management page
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
  'Paginated user listing for app admins. Supports search, role, and status filters. SECURITY DEFINER to read all profiles.';

REVOKE ALL ON FUNCTION public.get_admin_users(int, int, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_users(int, int, text, text, text) TO authenticated;
