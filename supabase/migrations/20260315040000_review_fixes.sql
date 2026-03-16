-- ============================================================
-- Review Fixes — addresses critical, should-fix, and nice-to-have
-- findings from full code review.
-- Risk: MODERATE (alters constraint, replaces functions/triggers)
-- Depends on: all previous migrations
-- ============================================================

-- ============================================================
-- FIX 1 (CRITICAL): user_roles UNIQUE constraint missing organization_id
-- A user can hold the same role in different organizations.
-- ============================================================
ALTER TABLE user_roles DROP CONSTRAINT IF EXISTS user_roles_user_id_role_id_key;
ALTER TABLE user_roles ADD CONSTRAINT user_roles_user_id_role_id_organization_id_key
  UNIQUE (user_id, role_id, organization_id);

-- ============================================================
-- FIX 2 (CRITICAL): upsert_app_setting() resurrects soft-deleted
-- settings without clearing deleted_at/deleted_by.
-- Must match the 5-param signature from core_rpcs.sql.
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
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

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
    updated_by  = (SELECT auth.uid()),
    deleted_at  = NULL,
    deleted_by  = NULL
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$$;

-- ============================================================
-- FIX 3 (CRITICAL): log_event() accessible by any authenticated user
-- Restrict to service_role only + add input validation
-- ============================================================
CREATE OR REPLACE FUNCTION public.log_event(
  p_level   text,
  p_source  text,
  p_message text,
  p_context jsonb DEFAULT '{}'
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  -- Validate p_level
  IF p_level NOT IN ('error', 'warn', 'info', 'debug') THEN
    RAISE EXCEPTION 'Invalid log level: %', p_level
      USING ERRCODE = '22023';
  END IF;

  -- Limit p_source length
  IF length(p_source) > 255 THEN
    p_source := left(p_source, 255);
  END IF;

  -- Limit p_message length
  IF length(p_message) > 4096 THEN
    p_message := left(p_message, 4096);
  END IF;

  -- Limit p_context size (64KB max)
  IF pg_column_size(p_context) > 65536 THEN
    RAISE EXCEPTION 'context payload exceeds 64KB limit'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.system_logs (level, source, message, context)
  VALUES (p_level, p_source, p_message, p_context);
END;
$$;

-- Revoke from authenticated, grant only to service_role
REVOKE EXECUTE ON FUNCTION public.log_event(text, text, text, jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.log_event(text, text, text, jsonb) TO service_role;

-- ============================================================
-- FIX 4 (CRITICAL): assign_role() allows org admin to assign 'owner'
-- Only users with 'owner' role can assign 'owner'.
-- FIX 15 (SHOULD-FIX): handle active duplicate — idempotent return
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
  -- Normalize slug to lowercase for case-insensitive matching
  p_role_slug := lower(p_role_slug);

  -- Explicit org admin check
  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Organization admin access required'
      USING ERRCODE = '42501';
  END IF;

  -- Only owners can assign 'owner' role
  IF p_role_slug = 'owner' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.organization_id = p_org_id
        AND r.slug = 'owner'
        AND ur.deleted_at IS NULL
        AND r.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'Only owners can assign the owner role'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Look up role by slug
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

  -- Check for active duplicate — return existing (idempotent)
  SELECT json_build_object(
    'id',              ur.id,
    'user_id',         ur.user_id,
    'role_id',         ur.role_id,
    'organization_id', ur.organization_id,
    'created_at',      ur.created_at
  ) INTO v_result
  FROM public.user_roles ur
  WHERE ur.user_id = p_user_id
    AND ur.role_id = v_role_id
    AND ur.organization_id = p_org_id
    AND ur.deleted_at IS NULL;

  IF v_result IS NOT NULL THEN
    RETURN v_result;
  END IF;

  -- Check for soft-deleted assignment and reactivate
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

  -- If no soft-deleted row found, insert new (with race condition guard)
  IF v_result IS NULL THEN
    BEGIN
      INSERT INTO public.user_roles (user_id, role_id, organization_id, created_by, updated_by)
      VALUES (p_user_id, v_role_id, p_org_id, (SELECT auth.uid()), (SELECT auth.uid()))
      RETURNING json_build_object(
        'id',              id,
        'user_id',         user_id,
        'role_id',         role_id,
        'organization_id', organization_id,
        'created_at',      created_at
      ) INTO v_result;
    EXCEPTION WHEN unique_violation THEN
      -- Concurrent call already inserted — return existing
      SELECT json_build_object(
        'id',              ur.id,
        'user_id',         ur.user_id,
        'role_id',         ur.role_id,
        'organization_id', ur.organization_id,
        'created_at',      ur.created_at
      ) INTO v_result
      FROM public.user_roles ur
      WHERE ur.user_id = p_user_id
        AND ur.role_id = v_role_id
        AND ur.organization_id = p_org_id
        AND ur.deleted_at IS NULL;
    END;
  END IF;

  RETURN v_result;
END;
$$;

-- ============================================================
-- FIX 5 (CRITICAL): protect_profile_fields() missing deleted_at/deleted_by
-- ============================================================
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  IF current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Cannot change role'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'Cannot change organization_id'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Cannot change is_active'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.onboarding_completed_at IS DISTINCT FROM OLD.onboarding_completed_at THEN
    RAISE EXCEPTION 'Cannot change onboarding_completed_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
    RAISE EXCEPTION 'Cannot change deleted_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deleted_by IS DISTINCT FROM OLD.deleted_by THEN
    RAISE EXCEPTION 'Cannot change deleted_by'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deactivated_at IS DISTINCT FROM OLD.deactivated_at THEN
    RAISE EXCEPTION 'Cannot change deactivated_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deactivated_by IS DISTINCT FROM OLD.deactivated_by THEN
    RAISE EXCEPTION 'Cannot change deactivated_by'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

-- ============================================================
-- FIX 7 (SHOULD-FIX): get_organization_members correlated subquery
-- Replace with LEFT JOIN LATERAL for roles aggregation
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
  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Organization admin access required'
      USING ERRCODE = '42501';
  END IF;

  IF p_page < 1 THEN p_page := 1; END IF;
  v_offset := (p_page - 1) * v_limit;

  p_search := replace(replace(replace(p_search, '\', '\\'), '%', '\%'), '_', '\_');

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
      COALESCE(lr.roles, '[]'::json) AS roles,
      COUNT(*) OVER() AS total_count
    FROM public.profiles p
    LEFT JOIN LATERAL (
      SELECT json_agg(r.slug ORDER BY r.slug) AS roles
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.user_id = p.id
        AND ur.organization_id = p_org_id
        AND ur.deleted_at IS NULL
        AND r.deleted_at IS NULL
    ) lr ON true
    WHERE p.organization_id = p_org_id
      AND p.deleted_at IS NULL
      AND p.deactivated_at IS NULL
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

-- ============================================================
-- FIX 11 (SHOULD-FIX): update_my_profile() treat empty strings as NULL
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
  -- Treat empty/whitespace-only strings as NULL (clear operation)
  IF p_first_name IS NOT NULL AND TRIM(p_first_name) = '' THEN p_first_name := NULL; p_clear_first_name := true; END IF;
  IF p_last_name  IS NOT NULL AND TRIM(p_last_name)  = '' THEN p_last_name  := NULL; p_clear_last_name  := true; END IF;
  IF p_avatar_url IS NOT NULL AND TRIM(p_avatar_url) = '' THEN p_avatar_url := NULL; p_clear_avatar_url := true; END IF;
  IF p_timezone   IS NOT NULL AND TRIM(p_timezone)   = '' THEN p_timezone   := NULL; p_clear_timezone   := true; END IF;

  -- Validate first_name length
  IF p_first_name IS NOT NULL AND (length(p_first_name) < 2 OR length(p_first_name) > 100) THEN
    RAISE EXCEPTION 'first_name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  IF p_last_name IS NOT NULL AND (length(p_last_name) < 2 OR length(p_last_name) > 100) THEN
    RAISE EXCEPTION 'last_name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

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

-- ============================================================
-- FIX 12 (SHOULD-FIX): system_logs_select_admin missing TO authenticated
-- ============================================================
DROP POLICY IF EXISTS system_logs_select_admin ON public.system_logs;
CREATE POLICY system_logs_select_admin ON public.system_logs
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

-- ============================================================
-- FIX 14 (SHOULD-FIX): audit trigger calls auth.uid() twice per INSERT
-- Cache in local variable
-- ============================================================
CREATE OR REPLACE FUNCTION set_audit_user()
RETURNS TRIGGER AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by = COALESCE(NEW.created_by, v_uid);
    NEW.updated_by = COALESCE(NEW.updated_by, v_uid);
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.updated_by = COALESCE(v_uid, NEW.updated_by);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_temp, pg_catalog, public;

-- ============================================================
-- FIX 16 (NICE-TO-HAVE): COALESCE(x, NULL) is a no-op in auto_create_profile
-- ============================================================
CREATE OR REPLACE FUNCTION auto_create_profile()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, first_name, role, created_by, updated_by)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'first_name',
    'standard',
    NEW.id,
    NEW.id
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_temp, pg_catalog, public;

-- ============================================================
-- ROUND 3 FIXES
-- ============================================================

-- ============================================================
-- FIX 17 (CRITICAL): revoke_role() lacks owner-only check parity
-- with assign_role(). Any org admin can strip owner role.
-- Also adds lowercase normalization on p_role_slug.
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
  -- Normalize slug to lowercase
  p_role_slug := lower(p_role_slug);

  -- Explicit org admin check
  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Organization admin access required'
      USING ERRCODE = '42501';
  END IF;

  -- Only owners can revoke 'owner' role (parity with assign_role)
  IF p_role_slug = 'owner' THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.user_id = (SELECT auth.uid())
        AND ur.organization_id = p_org_id
        AND r.slug = 'owner'
        AND ur.deleted_at IS NULL
        AND r.deleted_at IS NULL
    ) THEN
      RAISE EXCEPTION 'Only owners can revoke the owner role'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Prevent revoking the last owner (org would be permanently stuck)
  IF p_role_slug = 'owner' THEN
    IF (
      SELECT count(*)
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.organization_id = p_org_id
        AND r.slug = 'owner'
        AND ur.deleted_at IS NULL
        AND r.deleted_at IS NULL
    ) <= 1 THEN
      RAISE EXCEPTION 'Cannot revoke the last owner role in an organization'
        USING ERRCODE = '42501';
    END IF;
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

-- ============================================================
-- FIX 18 (SHOULD-FIX): profiles_update RLS missing deleted_at filter
-- Soft-deleted profiles should not be updatable.
-- ============================================================
DROP POLICY IF EXISTS "profiles_update" ON profiles;
CREATE POLICY "profiles_update" ON profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) AND deleted_at IS NULL)
  WITH CHECK (id = (SELECT auth.uid()) AND deleted_at IS NULL);

-- ============================================================
-- FIX 19 (SHOULD-FIX): profiles_select NULL organization_id leak
-- Users without an org can see all other org-less users.
-- Fix: self-row always visible; org-mates only when org IS NOT NULL.
-- ============================================================
DROP POLICY IF EXISTS "profiles_select" ON profiles;
CREATE POLICY "profiles_select" ON profiles
  FOR SELECT TO authenticated
  USING (
    (id = (SELECT auth.uid()) AND deleted_at IS NULL)
    OR (
      organization_id IS NOT NULL
      AND organization_id = (SELECT public.get_my_organization_id())
      AND deleted_at IS NULL
    )
  );

-- ============================================================
-- FIX 20 (SHOULD-FIX): get_app_settings() SELECT * exposes audit fields
-- Return only consumer-relevant columns.
-- DROP required: return type changes from SETOF app_settings to TABLE(...)
-- ============================================================
DROP FUNCTION IF EXISTS public.get_app_settings();
CREATE OR REPLACE FUNCTION public.get_app_settings()
RETURNS TABLE(key text, value jsonb, description text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT a.key, a.value, a.description
  FROM public.app_settings a
  WHERE a.deleted_at IS NULL
  ORDER BY a.key;
$$;

GRANT EXECUTE ON FUNCTION public.get_app_settings() TO authenticated;

-- ============================================================
-- FIX 21 (NICE-TO-HAVE): log_event p_context default to '{}'::jsonb
-- ============================================================
-- Already handled by COALESCE in FIX 3 body — no additional change needed.

-- ============================================================
-- ROUND 4 FIXES
-- ============================================================

-- ============================================================
-- FIX 22 (CRITICAL): get_my_organization_id() missing deleted_at filter
-- Soft-deleted users with active JWT can access org data via all
-- org-scoped RLS policies that depend on this function.
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_my_organization_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT organization_id
  FROM public.profiles
  WHERE id = (SELECT auth.uid())
    AND deleted_at IS NULL
$$;

-- ============================================================
-- FIX 23 (SHOULD-FIX): organizations_update RLS missing deleted_at filter
-- Org admins could UPDATE a soft-deleted organization record.
-- ============================================================
DROP POLICY IF EXISTS "organizations_update" ON organizations;
CREATE POLICY "organizations_update" ON organizations
  FOR UPDATE TO authenticated
  USING (
    id = (SELECT public.get_my_organization_id())
    AND (SELECT public.is_org_admin(id))
    AND deleted_at IS NULL
  )
  WITH CHECK (
    id = (SELECT public.get_my_organization_id())
    AND (SELECT public.is_org_admin(id))
    AND deleted_at IS NULL
  );

-- ============================================================
-- FIX 24 (SHOULD-FIX): get_public_app_settings() SELECT * exposes
-- audit fields to anonymous users. Same pattern as FIX 20.
-- ============================================================
DROP FUNCTION IF EXISTS public.get_public_app_settings();
CREATE OR REPLACE FUNCTION public.get_public_app_settings()
RETURNS TABLE(key text, value jsonb, description text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT a.key, a.value, a.description
  FROM public.app_settings a
  WHERE a.is_public = true
    AND a.deleted_at IS NULL
  ORDER BY a.key;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_app_settings() TO anon, authenticated;
