-- ============================================================
-- Phase 1A-5: RPC Functions
-- Frontend data access layer (RPC-first pattern). All user-facing
-- queries and mutations go through these functions.
-- Risk: SAFE (additive — functions only)
-- ============================================================

-- ============================================================
-- 1. get_my_profile() — returns current user's profile + roles
-- Consumer: frontend profile page, auth context
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_result json;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000'; -- invalid_authorization_specification
  END IF;

  SELECT json_build_object(
    'id',                      p.id,
    'tenant_id',               p.tenant_id,
    'display_name',            p.display_name,
    'avatar_url',              p.avatar_url,
    'is_active',               p.is_active,
    'onboarding_completed_at', p.onboarding_completed_at,
    'created_at',              p.created_at,
    'updated_at',              p.updated_at,
    'roles',                   COALESCE(
      (SELECT json_agg(r.name ORDER BY r.name)
       FROM public.user_roles ur
       JOIN public.roles r ON r.id = ur.role_id
       WHERE ur.user_id = p.id
         AND ur.deleted_at IS NULL
         AND r.deleted_at IS NULL),
      '[]'::json
    )
  ) INTO v_result
  FROM public.profiles p
  WHERE p.id = (SELECT auth.uid())
    AND p.deleted_at IS NULL;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.get_my_profile() IS
  'Returns current user profile with role names array. Used by auth context and profile page.';

GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;

-- ============================================================
-- 2. update_my_profile() — updates own profile fields
-- Consumer: profile settings form
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_my_profile(
  p_display_name       text    DEFAULT NULL,
  p_avatar_url         text    DEFAULT NULL,
  p_clear_display_name boolean DEFAULT false,
  p_clear_avatar_url   boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_result json;
BEGIN
  -- Validate display_name length
  IF p_display_name IS NOT NULL AND length(p_display_name) > 100 THEN
    RAISE EXCEPTION 'display_name must be 100 characters or fewer'
      USING ERRCODE = '22023'; -- invalid_parameter_value
  END IF;

  -- Validate avatar_url format and length
  IF p_avatar_url IS NOT NULL THEN
    IF length(p_avatar_url) > 2048 THEN
      RAISE EXCEPTION 'avatar_url must be 2048 characters or fewer'
        USING ERRCODE = '22023';
    END IF;
    IF NOT p_avatar_url LIKE 'https://%' THEN
      RAISE EXCEPTION 'avatar_url must start with https://'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE public.profiles
  SET
    display_name = CASE
      WHEN p_clear_display_name THEN NULL
      WHEN p_display_name IS NOT NULL THEN p_display_name
      ELSE display_name
    END,
    avatar_url = CASE
      WHEN p_clear_avatar_url THEN NULL
      WHEN p_avatar_url IS NOT NULL THEN p_avatar_url
      ELSE avatar_url
    END,
    updated_at   = now(),
    updated_by   = (SELECT auth.uid())
  WHERE id = (SELECT auth.uid())
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',                      id,
    'tenant_id',               tenant_id,
    'display_name',            display_name,
    'avatar_url',              avatar_url,
    'is_active',               is_active,
    'onboarding_completed_at', onboarding_completed_at,
    'created_at',              created_at,
    'updated_at',              updated_at
  ) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002'; -- no_data_found
  END IF;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.update_my_profile(text, text, boolean, boolean) IS
  'Updates current user display_name and/or avatar_url. Use p_clear_* to set a field to NULL.';

GRANT EXECUTE ON FUNCTION public.update_my_profile(text, text, boolean, boolean) TO authenticated;

-- ============================================================
-- 3. get_app_settings() — returns global + tenant settings
-- Consumer: app config loader
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_app_settings()
RETURNS SETOF app_settings
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_temp, pg_catalog, public
AS $$
  -- Global settings (tenant_id IS NULL) are intentionally accessible to all
  -- authenticated users, including those without a tenant. This is by design:
  -- global settings contain non-sensitive app configuration.
  SELECT *
  FROM public.app_settings
  WHERE (tenant_id IS NULL OR tenant_id = public.get_my_tenant_id())
    AND deleted_at IS NULL
  ORDER BY key;
$$;

COMMENT ON FUNCTION public.get_app_settings() IS
  'Returns global settings (tenant_id IS NULL) plus settings for the current user tenant.';

GRANT EXECUTE ON FUNCTION public.get_app_settings() TO authenticated;

-- ============================================================
-- 4. upsert_app_setting() — create or update a tenant setting
-- Consumer: admin settings panel
-- ============================================================
CREATE OR REPLACE FUNCTION public.upsert_app_setting(
  p_key   text,
  p_value jsonb
)
RETURNS app_settings
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_tenant_id uuid := public.get_my_tenant_id();
  v_result    public.app_settings;
BEGIN
  -- RLS on app_settings enforces admin-only writes;
  -- this function relies on that policy.

  -- Validate key format: lowercase, starts with letter, 2-64 chars, only a-z, 0-9, _
  IF p_key !~ '^[a-z][a-z0-9_]{1,63}$' THEN
    RAISE EXCEPTION 'Invalid setting key: must be 2-64 lowercase alphanumeric chars starting with a letter'
      USING ERRCODE = '22023'; -- invalid_parameter_value
  END IF;

  INSERT INTO public.app_settings (tenant_id, key, value, created_by, updated_by)
  VALUES (v_tenant_id, p_key, p_value, (SELECT auth.uid()), (SELECT auth.uid()))
  ON CONFLICT (tenant_id, key)
  DO UPDATE SET
    value      = EXCLUDED.value,
    updated_at = now(),
    updated_by = (SELECT auth.uid())
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.upsert_app_setting(text, jsonb) IS
  'Inserts or updates a tenant-scoped app setting. Admin-only access enforced by RLS.';

GRANT EXECUTE ON FUNCTION public.upsert_app_setting(text, jsonb) TO authenticated;

-- ============================================================
-- 5. get_tenant_members() — paginated tenant member list
-- SECURITY DEFINER: reads profiles across users in the tenant.
-- Consumer: admin member management page
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_tenant_members(
  p_page   int  DEFAULT 1,
  p_search text DEFAULT ''
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_tenant_id uuid := public.get_my_tenant_id();
  v_limit     int  := 20;
  v_offset    int;
  v_total     int;
  v_members   json;
BEGIN
  -- Explicit admin check: SECURITY DEFINER bypasses RLS
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501'; -- insufficient_privilege
  END IF;

  -- Clamp page to minimum 1
  IF p_page < 1 THEN p_page := 1; END IF;
  v_offset := (p_page - 1) * v_limit;

  -- Escape ILIKE wildcards to prevent pattern injection
  p_search := replace(replace(replace(p_search, '\', '\\'), '%', '\%'), '_', '\_');

  -- Single query with COUNT(*) OVER() to avoid duplicate scan
  SELECT
    COALESCE(json_agg(row_to_json(m) ORDER BY m.display_name), '[]'::json),
    COALESCE(max(m.total_count), 0)
  INTO v_members, v_total
  FROM (
    SELECT
      p.id,
      p.display_name,
      p.avatar_url,
      p.is_active,
      p.created_at,
      u.email,
      COALESCE(
        (SELECT json_agg(r.name ORDER BY r.name)
         FROM public.user_roles ur
         JOIN public.roles r ON r.id = ur.role_id
         WHERE ur.user_id = p.id
           AND ur.deleted_at IS NULL
           AND r.deleted_at IS NULL),
        '[]'::json
      ) AS roles,
      COUNT(*) OVER() AS total_count
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE p.tenant_id = v_tenant_id
      AND p.deleted_at IS NULL
      AND (
        p_search = ''
        OR p.display_name ILIKE '%' || p_search || '%'
        OR u.email ILIKE '%' || p_search || '%'
      )
    ORDER BY p.display_name
    LIMIT v_limit
    OFFSET v_offset
  ) m;

  RETURN json_build_object(
    'members', v_members,
    'total',   v_total,
    'page',    p_page,
    'pages',   GREATEST(CEIL(v_total::numeric / v_limit), 1)
  );
END;
$$;

COMMENT ON FUNCTION public.get_tenant_members(int, text) IS
  'Paginated tenant member list with roles. Admin only. SECURITY DEFINER to read across profiles.';

GRANT EXECUTE ON FUNCTION public.get_tenant_members(int, text) TO authenticated;

-- ============================================================
-- 6. assign_role() — assigns a role to a user in the tenant
-- SECURITY DEFINER: writes user_roles for another user.
-- Consumer: admin role management
-- ============================================================
CREATE OR REPLACE FUNCTION public.assign_role(
  p_user_id   uuid,
  p_role_name text
)
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_tenant_id uuid := public.get_my_tenant_id();
  v_role_id   uuid;
  v_result    json;
BEGIN
  -- Explicit admin check
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  -- Look up role in the same tenant
  SELECT id INTO v_role_id
  FROM public.roles
  WHERE name = p_role_name
    AND tenant_id = v_tenant_id
    AND deleted_at IS NULL;

  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'Role "%" not found in tenant', p_role_name
      USING ERRCODE = 'P0002';
  END IF;

  -- Verify target user belongs to the same tenant
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id
      AND tenant_id = v_tenant_id
      AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'User not found in tenant'
      USING ERRCODE = 'P0002';
  END IF;

  -- Check for soft-deleted assignment and reactivate if found
  UPDATE public.user_roles
  SET
    deleted_at = NULL,
    deleted_by = NULL,
    updated_at = now(),
    updated_by = (SELECT auth.uid())
  WHERE user_id = p_user_id
    AND role_id = v_role_id
    AND tenant_id = v_tenant_id
    AND deleted_at IS NOT NULL
  RETURNING json_build_object(
    'id',        id,
    'user_id',   user_id,
    'role_id',   role_id,
    'tenant_id', tenant_id,
    'created_at', created_at
  ) INTO v_result;

  -- If no soft-deleted row found, insert new
  IF v_result IS NULL THEN
    INSERT INTO public.user_roles (user_id, role_id, tenant_id, created_by, updated_by)
    VALUES (p_user_id, v_role_id, v_tenant_id, (SELECT auth.uid()), (SELECT auth.uid()))
    RETURNING json_build_object(
      'id',        id,
      'user_id',   user_id,
      'role_id',   role_id,
      'tenant_id', tenant_id,
      'created_at', created_at
    ) INTO v_result;
  END IF;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.assign_role(uuid, text) IS
  'Assigns a role to a user in the callers tenant. Admin only. SECURITY DEFINER to write user_roles for another user.';

GRANT EXECUTE ON FUNCTION public.assign_role(uuid, text) TO authenticated;

-- ============================================================
-- 7. revoke_role() — soft-deletes a role assignment
-- SECURITY DEFINER: writes user_roles for another user.
-- Consumer: admin role management
-- ============================================================
CREATE OR REPLACE FUNCTION public.revoke_role(
  p_user_id   uuid,
  p_role_name text
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_tenant_id uuid := public.get_my_tenant_id();
  v_role_id   uuid;
  v_affected  int;
BEGIN
  -- Explicit admin check
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  -- Look up role in the same tenant
  SELECT id INTO v_role_id
  FROM public.roles
  WHERE name = p_role_name
    AND tenant_id = v_tenant_id
    AND deleted_at IS NULL;

  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'Role "%" not found in tenant', p_role_name
      USING ERRCODE = 'P0002';
  END IF;

  -- Soft delete the assignment
  UPDATE public.user_roles
  SET
    deleted_at = now(),
    deleted_by = (SELECT auth.uid()),
    updated_at = now(),
    updated_by = (SELECT auth.uid())
  WHERE user_id = p_user_id
    AND role_id = v_role_id
    AND tenant_id = v_tenant_id
    AND deleted_at IS NULL;

  GET DIAGNOSTICS v_affected = ROW_COUNT;

  IF v_affected = 0 THEN
    RAISE EXCEPTION 'Role assignment not found for user'
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;

COMMENT ON FUNCTION public.revoke_role(uuid, text) IS
  'Soft-deletes a role assignment for a user. Admin only. SECURITY DEFINER to write user_roles for another user.';

GRANT EXECUTE ON FUNCTION public.revoke_role(uuid, text) TO authenticated;

-- ============================================================
-- Rollback
-- ============================================================
-- DROP FUNCTION IF EXISTS public.revoke_role(uuid, text);
-- DROP FUNCTION IF EXISTS public.assign_role(uuid, text);
-- DROP FUNCTION IF EXISTS public.get_tenant_members(int, text);
-- DROP FUNCTION IF EXISTS public.upsert_app_setting(text, jsonb);
-- DROP FUNCTION IF EXISTS public.get_app_settings();
-- DROP FUNCTION IF EXISTS public.update_my_profile(text, text, boolean, boolean);
-- DROP FUNCTION IF EXISTS public.get_my_profile();
