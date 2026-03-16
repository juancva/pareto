-- ============================================================
-- Phase 1A-5: RPC Functions
-- Frontend data access layer (RPC-first pattern). All user-facing
-- queries and mutations go through these functions.
-- Risk: SAFE (additive — functions only)
-- ============================================================

-- ============================================================
-- 1. get_my_profile() — returns current user's profile + org roles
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
      USING ERRCODE = '28000';
  END IF;

  SELECT json_build_object(
    'id',                      p.id,
    'organization_id',         p.organization_id,
    'email',                   p.email,
    'first_name',              p.first_name,
    'last_name',               p.last_name,
    'avatar_url',              p.avatar_url,
    'timezone',                p.timezone,
    'role',                    p.role,
    'is_active',               p.is_active,
    'onboarding_completed_at', p.onboarding_completed_at,
    'deactivated_at',          p.deactivated_at,
    'created_at',              p.created_at,
    'updated_at',              p.updated_at,
    'org_roles',               COALESCE(
      (SELECT json_agg(r.slug ORDER BY r.slug)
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
  'Returns current user profile with org role slugs array. Used by auth context and profile page.';

GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;

-- ============================================================
-- 2. update_my_profile() — updates own profile fields
-- Consumer: profile settings form
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_my_profile(
  p_first_name       text    DEFAULT NULL,
  p_last_name        text    DEFAULT NULL,
  p_avatar_url       text    DEFAULT NULL,
  p_timezone         text    DEFAULT NULL,
  p_clear_first_name boolean DEFAULT false,
  p_clear_last_name  boolean DEFAULT false,
  p_clear_avatar_url boolean DEFAULT false,
  p_clear_timezone   boolean DEFAULT false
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
  -- Validate first_name length
  IF p_first_name IS NOT NULL AND (length(p_first_name) < 2 OR length(p_first_name) > 100) THEN
    RAISE EXCEPTION 'first_name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  -- Validate last_name length
  IF p_last_name IS NOT NULL AND (length(p_last_name) < 2 OR length(p_last_name) > 100) THEN
    RAISE EXCEPTION 'last_name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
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
    first_name = CASE
      WHEN p_clear_first_name THEN NULL
      WHEN p_first_name IS NOT NULL THEN p_first_name
      ELSE first_name
    END,
    last_name = CASE
      WHEN p_clear_last_name THEN NULL
      WHEN p_last_name IS NOT NULL THEN p_last_name
      ELSE last_name
    END,
    avatar_url = CASE
      WHEN p_clear_avatar_url THEN NULL
      WHEN p_avatar_url IS NOT NULL THEN p_avatar_url
      ELSE avatar_url
    END,
    timezone = CASE
      WHEN p_clear_timezone THEN NULL
      WHEN p_timezone IS NOT NULL THEN p_timezone
      ELSE timezone
    END,
    updated_at = now(),
    updated_by = (SELECT auth.uid())
  WHERE id = (SELECT auth.uid())
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',                      id,
    'organization_id',         organization_id,
    'email',                   email,
    'first_name',              first_name,
    'last_name',               last_name,
    'avatar_url',              avatar_url,
    'timezone',                timezone,
    'role',                    role,
    'is_active',               is_active,
    'onboarding_completed_at', onboarding_completed_at,
    'created_at',              created_at,
    'updated_at',              updated_at
  ) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.update_my_profile(text, text, text, text, boolean, boolean, boolean, boolean) IS
  'Updates current user profile fields. Use p_clear_* to set a field to NULL.';

GRANT EXECUTE ON FUNCTION public.update_my_profile(text, text, text, text, boolean, boolean, boolean, boolean) TO authenticated;

-- ============================================================
-- 3. get_app_settings() — returns global settings
-- Consumer: app config loader
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_app_settings()
RETURNS SETOF app_settings
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT *
  FROM public.app_settings
  WHERE deleted_at IS NULL
  ORDER BY key;
$$;

COMMENT ON FUNCTION public.get_app_settings() IS
  'Returns all global app settings.';

GRANT EXECUTE ON FUNCTION public.get_app_settings() TO authenticated;

-- ============================================================
-- 4. upsert_app_setting() — create or update a global setting
-- Consumer: admin settings panel
-- ============================================================
CREATE OR REPLACE FUNCTION public.upsert_app_setting(
  p_key         text,
  p_value       jsonb,
  p_description text    DEFAULT NULL,
  p_value_type  text    DEFAULT 'string',
  p_is_public   boolean DEFAULT false
)
RETURNS app_settings
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_result public.app_settings;
BEGIN
  -- Explicit admin check: SECURITY DEFINER bypasses RLS
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  -- Validate key format: lowercase, starts with letter, 2-64 chars, only a-z, 0-9, _
  IF p_key !~ '^[a-z][a-z0-9_]{1,63}$' THEN
    RAISE EXCEPTION 'Invalid setting key: must be 2-64 lowercase alphanumeric chars starting with a letter'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.app_settings (key, value, description, value_type, is_public, created_by, updated_by)
  VALUES (p_key, p_value, p_description, p_value_type, p_is_public, (SELECT auth.uid()), (SELECT auth.uid()))
  ON CONFLICT (key)
  DO UPDATE SET
    value       = EXCLUDED.value,
    description = COALESCE(EXCLUDED.description, app_settings.description),
    value_type  = EXCLUDED.value_type,
    is_public   = EXCLUDED.is_public,
    updated_at  = now(),
    updated_by  = (SELECT auth.uid())
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.upsert_app_setting(text, jsonb, text, text, boolean) IS
  'Inserts or updates a global app setting. App admin only.';

GRANT EXECUTE ON FUNCTION public.upsert_app_setting(text, jsonb, text, text, boolean) TO authenticated;

-- ============================================================
-- 4b. get_public_app_settings() — returns public settings (anon-safe)
-- Consumer: public pages (terms, privacy policy, landing)
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_public_app_settings()
RETURNS SETOF app_settings
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT *
  FROM public.app_settings
  WHERE is_public = true
    AND deleted_at IS NULL
  ORDER BY key;
$$;

COMMENT ON FUNCTION public.get_public_app_settings() IS
  'Returns public app settings. Accessible by anon and authenticated users.';

GRANT EXECUTE ON FUNCTION public.get_public_app_settings() TO anon, authenticated;

-- ============================================================
-- 5. get_organization_members() — paginated org member list
-- SECURITY DEFINER: reads profiles across users in the org.
-- Consumer: admin member management page
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_organization_members(
  p_org_id uuid,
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
  v_limit   int := 20;
  v_offset  int;
  v_total   int;
  v_members json;
BEGIN
  -- Explicit org admin check: SECURITY DEFINER bypasses RLS
  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Organization admin access required'
      USING ERRCODE = '42501';
  END IF;

  -- Clamp page to minimum 1
  IF p_page < 1 THEN p_page := 1; END IF;
  v_offset := (p_page - 1) * v_limit;

  -- Escape ILIKE wildcards to prevent pattern injection
  p_search := replace(replace(replace(p_search, '\', '\\'), '%', '\%'), '_', '\_');

  -- Single query with COUNT(*) OVER() to avoid duplicate scan
  SELECT
    COALESCE(json_agg(row_to_json(m) ORDER BY m.last_name, m.first_name), '[]'::json),
    COALESCE(max(m.total_count), 0)
  INTO v_members, v_total
  FROM (
    SELECT
      p.id,
      p.email,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.is_active,
      p.created_at,
      COALESCE(
        (SELECT json_agg(r.slug ORDER BY r.slug)
         FROM public.user_roles ur
         JOIN public.roles r ON r.id = ur.role_id
         WHERE ur.user_id = p.id
           AND ur.organization_id = p_org_id
           AND ur.deleted_at IS NULL
           AND r.deleted_at IS NULL),
        '[]'::json
      ) AS roles,
      COUNT(*) OVER() AS total_count
    FROM public.profiles p
    WHERE p.organization_id = p_org_id
      AND p.deleted_at IS NULL
      AND (
        p_search = ''
        OR p.first_name ILIKE '%' || p_search || '%'
        OR p.last_name ILIKE '%' || p_search || '%'
        OR p.email ILIKE '%' || p_search || '%'
      )
    ORDER BY p.last_name, p.first_name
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

COMMENT ON FUNCTION public.get_organization_members(uuid, int, text) IS
  'Paginated organization member list with roles. Org admin only. SECURITY DEFINER to read across profiles.';

GRANT EXECUTE ON FUNCTION public.get_organization_members(uuid, int, text) TO authenticated;

-- ============================================================
-- 6. assign_role() — assigns a role to a user in an organization
-- SECURITY DEFINER: writes user_roles for another user.
-- Consumer: admin role management
-- ============================================================
CREATE OR REPLACE FUNCTION public.assign_role(
  p_user_id   uuid,
  p_role_slug text,
  p_org_id    uuid
)
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_role_id uuid;
  v_result  json;
BEGIN
  -- Explicit org admin check
  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Organization admin access required'
      USING ERRCODE = '42501';
  END IF;

  -- Look up role by slug (global table)
  SELECT id INTO v_role_id
  FROM public.roles
  WHERE slug = p_role_slug
    AND deleted_at IS NULL;

  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'Role "%" not found', p_role_slug
      USING ERRCODE = 'P0002';
  END IF;

  -- Verify target user belongs to the same organization
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id
      AND organization_id = p_org_id
      AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'User not found in organization'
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
    AND organization_id = p_org_id
    AND deleted_at IS NOT NULL
  RETURNING json_build_object(
    'id',              id,
    'user_id',         user_id,
    'role_id',         role_id,
    'organization_id', organization_id,
    'created_at',      created_at
  ) INTO v_result;

  -- If no soft-deleted row found, insert new
  IF v_result IS NULL THEN
    INSERT INTO public.user_roles (user_id, role_id, organization_id, created_by, updated_by)
    VALUES (p_user_id, v_role_id, p_org_id, (SELECT auth.uid()), (SELECT auth.uid()))
    RETURNING json_build_object(
      'id',              id,
      'user_id',         user_id,
      'role_id',         role_id,
      'organization_id', organization_id,
      'created_at',      created_at
    ) INTO v_result;
  END IF;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.assign_role(uuid, text, uuid) IS
  'Assigns a role to a user in an organization. Org admin only. SECURITY DEFINER to write user_roles for another user.';

GRANT EXECUTE ON FUNCTION public.assign_role(uuid, text, uuid) TO authenticated;

-- ============================================================
-- 7. revoke_role() — soft-deletes a role assignment
-- SECURITY DEFINER: writes user_roles for another user.
-- Consumer: admin role management
-- ============================================================
CREATE OR REPLACE FUNCTION public.revoke_role(
  p_user_id   uuid,
  p_role_slug text,
  p_org_id    uuid
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_role_id  uuid;
  v_affected int;
BEGIN
  -- Explicit org admin check
  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Organization admin access required'
      USING ERRCODE = '42501';
  END IF;

  -- Look up role by slug (global table)
  SELECT id INTO v_role_id
  FROM public.roles
  WHERE slug = p_role_slug
    AND deleted_at IS NULL;

  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'Role "%" not found', p_role_slug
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
    AND organization_id = p_org_id
    AND deleted_at IS NULL;

  GET DIAGNOSTICS v_affected = ROW_COUNT;

  IF v_affected = 0 THEN
    RAISE EXCEPTION 'Role assignment not found for user'
      USING ERRCODE = 'P0002';
  END IF;
END;
$$;

COMMENT ON FUNCTION public.revoke_role(uuid, text, uuid) IS
  'Soft-deletes a role assignment for a user. Org admin only. SECURITY DEFINER to write user_roles for another user.';

GRANT EXECUTE ON FUNCTION public.revoke_role(uuid, text, uuid) TO authenticated;

-- ============================================================
-- Rollback
-- ============================================================
-- DROP FUNCTION IF EXISTS public.revoke_role(uuid, text, uuid);
-- DROP FUNCTION IF EXISTS public.assign_role(uuid, text, uuid);
-- DROP FUNCTION IF EXISTS public.get_organization_members(uuid, int, text);
-- DROP FUNCTION IF EXISTS public.get_public_app_settings();
-- DROP FUNCTION IF EXISTS public.upsert_app_setting(text, jsonb, text, text, boolean);
-- DROP FUNCTION IF EXISTS public.get_app_settings();
-- DROP FUNCTION IF EXISTS public.update_my_profile(text, text, text, text, boolean, boolean, boolean, boolean);
-- DROP FUNCTION IF EXISTS public.get_my_profile();
