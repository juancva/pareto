-- ============================================================
-- Review Round 6 Fixes — Final full-review findings
-- Risk: MODERATE (function replacements, no data changes)
-- ============================================================

-- ============================================================
-- FIX 36 (CRITICAL): Restore get_organization_members to SECURITY DEFINER
-- SECURITY INVOKER breaks multi-org: user_roles RLS filters by
-- get_my_organization_id() (caller's profile org), not p_org_id.
-- Also: add pg_temp to search_path, add deactivated_at IS NULL filter.
-- [code-reviewer + security-reviewer + edge-cases-reviewer]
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
  v_limit  int := 20;
  v_total  bigint;
  v_max_page int;
  v_safe_search text;
BEGIN
  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Org admin access required'
      USING ERRCODE = '42501';
  END IF;

  p_page := GREATEST(p_page, 1);
  v_safe_search := TRIM(p_search);
  v_safe_search := replace(replace(replace(v_safe_search, '\', '\\'), '%', '\%'), '_', '\_');

  SELECT count(*) INTO v_total
  FROM public.profiles pr
  WHERE pr.organization_id = p_org_id
    AND pr.deleted_at IS NULL
    AND pr.deactivated_at IS NULL
    AND (
      v_safe_search = '' OR (
        pr.first_name ILIKE '%' || v_safe_search || '%'
        OR pr.last_name ILIKE '%' || v_safe_search || '%'
        OR pr.email ILIKE '%' || v_safe_search || '%'
      )
    );

  v_max_page := GREATEST(CEIL(v_total::numeric / v_limit), 1)::int;
  p_page := LEAST(p_page, v_max_page);

  RETURN json_build_object(
    'members', COALESCE(
      (SELECT json_agg(m ORDER BY m.email) FROM (
        SELECT
          pr.id,
          pr.email,
          pr.first_name,
          pr.last_name,
          pr.avatar_url,
          pr.is_active,
          pr.created_at,
          COALESCE(
            (SELECT json_agg(r.slug ORDER BY r.slug)
             FROM public.user_roles ur
             JOIN public.roles r ON r.id = ur.role_id
             WHERE ur.user_id = pr.id
               AND ur.organization_id = p_org_id
               AND ur.deleted_at IS NULL
               AND r.deleted_at IS NULL),
            '[]'::json
          ) AS roles
        FROM public.profiles pr
        WHERE pr.organization_id = p_org_id
          AND pr.deleted_at IS NULL
          AND pr.deactivated_at IS NULL
          AND (
            v_safe_search = '' OR (
              pr.first_name ILIKE '%' || v_safe_search || '%'
              OR pr.last_name ILIKE '%' || v_safe_search || '%'
              OR pr.email ILIKE '%' || v_safe_search || '%'
            )
          )
        ORDER BY pr.email
        LIMIT v_limit OFFSET (p_page - 1) * v_limit
      ) m),
      '[]'::json
    ),
    'total',   v_total,
    'page',    p_page,
    'pages',   v_max_page
  );
END;
$$;

-- ============================================================
-- FIX 37 (SHOULD-FIX): Fix get_my_profile search_path — add pg_temp
-- [code-reviewer + security-reviewer + edge-cases-reviewer]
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

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found or deactivated'
      USING ERRCODE = '28000';
  END IF;

  RETURN v_result;
END;
$$;

-- ============================================================
-- FIX 38 (SHOULD-FIX): get_app_settings — RETURNS TABLE, not SETOF
-- Prevents leaking audit columns and future sensitive fields.
-- [performance-reviewer + architecture-reviewer]
-- ============================================================
DROP FUNCTION IF EXISTS public.get_app_settings();
CREATE FUNCTION public.get_app_settings()
RETURNS TABLE (key text, value jsonb, description text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT key, value, description
  FROM public.app_settings
  WHERE deleted_at IS NULL
  ORDER BY key;
$$;

COMMENT ON FUNCTION public.get_app_settings() IS
  'Returns all global app settings (key, value, description only).';

GRANT EXECUTE ON FUNCTION public.get_app_settings() TO authenticated;

-- ============================================================
-- FIX 39 (SHOULD-FIX): get_public_app_settings — RETURNS TABLE, not SETOF
-- [performance-reviewer + security surface]
-- ============================================================
DROP FUNCTION IF EXISTS public.get_public_app_settings();
CREATE FUNCTION public.get_public_app_settings()
RETURNS TABLE (key text, value jsonb, description text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT key, value, description
  FROM public.app_settings
  WHERE is_public = true
    AND deleted_at IS NULL
  ORDER BY key;
$$;

COMMENT ON FUNCTION public.get_public_app_settings() IS
  'Returns public app settings (key, value, description only). Anonymous-safe.';

GRANT EXECUTE ON FUNCTION public.get_public_app_settings() TO anon, authenticated;

-- ============================================================
-- FIX 40 (SHOULD-FIX): FORCE ROW LEVEL SECURITY on system_logs
-- Table owner (postgres) bypasses RLS by default.
-- [security-reviewer]
-- ============================================================
ALTER TABLE public.system_logs FORCE ROW LEVEL SECURITY;

-- ============================================================
-- FIX 41 (NIT): Add public. schema prefix to trigger functions
-- Ensures correct schema resolution regardless of session search_path.
-- [security-reviewer]
-- ============================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = pg_temp, pg_catalog, public;

CREATE OR REPLACE FUNCTION public.set_audit_user()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by = COALESCE(NEW.created_by, (SELECT auth.uid()));
    NEW.updated_by = COALESCE(NEW.updated_by, (SELECT auth.uid()));
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.updated_by = COALESCE((SELECT auth.uid()), NEW.updated_by);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = pg_temp, pg_catalog, public;

-- ============================================================
-- FIX 42 (NIT): Trim p_timezone before validation in update_my_profile
-- Spaces around valid timezone names cause false rejection.
-- [edge-cases-reviewer]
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
  -- Trim all text inputs first
  IF p_first_name IS NOT NULL THEN p_first_name := TRIM(p_first_name); END IF;
  IF p_last_name  IS NOT NULL THEN p_last_name  := TRIM(p_last_name);  END IF;
  IF p_avatar_url IS NOT NULL THEN p_avatar_url := TRIM(p_avatar_url); END IF;
  IF p_timezone   IS NOT NULL THEN p_timezone   := TRIM(p_timezone);   END IF;

  -- Treat empty strings as clear operations
  IF p_first_name IS NOT NULL AND p_first_name = '' THEN p_first_name := NULL; p_clear_first_name := true; END IF;
  IF p_last_name  IS NOT NULL AND p_last_name  = '' THEN p_last_name  := NULL; p_clear_last_name  := true; END IF;
  IF p_avatar_url IS NOT NULL AND p_avatar_url = '' THEN p_avatar_url := NULL; p_clear_avatar_url := true; END IF;
  IF p_timezone   IS NOT NULL AND p_timezone   = '' THEN p_timezone   := NULL; p_clear_timezone   := true; END IF;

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

  -- Validate timezone against pg_catalog (already trimmed above)
  IF p_timezone IS NOT NULL AND NOT p_clear_timezone THEN
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name = p_timezone) THEN
      RAISE EXCEPTION 'Invalid timezone: %', p_timezone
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
-- FIX 43 (NIT): auto_create_profile normalize empty string to NULL
-- Signup allows '' first_name which bypasses update_my_profile's
-- 2-char minimum. Normalize empty/whitespace to NULL.
-- [code-reviewer]
-- ============================================================
CREATE OR REPLACE FUNCTION auto_create_profile()
RETURNS TRIGGER AS $$
DECLARE
  v_first_name text;
BEGIN
  v_first_name := LEFT(TRIM(NEW.raw_user_meta_data->>'first_name'), 100);
  IF v_first_name = '' THEN v_first_name := NULL; END IF;

  INSERT INTO public.profiles (id, email, first_name, role, created_by, updated_by)
  VALUES (
    NEW.id,
    NEW.email,
    v_first_name,
    'standard',
    NEW.id,
    NEW.id
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_temp, pg_catalog, public;

-- ============================================================
-- FIX 44 (NIT): Remove unused moddatetime extension
-- All updated_at handling uses custom set_updated_at() trigger.
-- [code-reviewer]
-- ============================================================
DROP EXTENSION IF EXISTS moddatetime;
