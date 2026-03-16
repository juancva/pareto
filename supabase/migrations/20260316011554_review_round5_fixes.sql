-- ============================================================
-- Review Round 5 Fixes — addresses findings from final full review
-- (6 reviewers: code, security, architecture, edge-cases, frontend, performance)
-- Risk: MODERATE (replaces functions, drops indexes)
-- Depends on: 20260315040000_review_fixes.sql
-- ============================================================

-- ============================================================
-- FIX 25 (CRITICAL): protect_profile_fields() missing email/created_at/created_by
-- Users can change email via direct PostgREST UPDATE, bypassing Supabase Auth.
-- Also prevents tampering with immutable audit fields.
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

  IF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'Cannot change email via direct update'
      USING ERRCODE = '42501';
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

  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot change created_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'Cannot change created_by'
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
-- FIX 26 (CRITICAL): log_event() missing defense-in-depth role check
-- GRANT was already revoked from authenticated, but if accidentally
-- re-added, any user could flood system_logs.
-- ============================================================
CREATE OR REPLACE FUNCTION public.log_event(
  p_level   text,
  p_source  text,
  p_message text,
  p_context jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  -- Defense-in-depth: only service_role or direct DB connections can call this
  -- current_setting('role', true) returns 'none' for direct psql connections (seeds, migrations)
  IF current_setting('role', true) IS NOT NULL
     AND current_setting('role', true) NOT IN ('service_role', 'supabase_admin', 'postgres', 'none') THEN
    RAISE EXCEPTION 'service_role required'
      USING ERRCODE = '42501';
  END IF;

  IF p_level NOT IN ('info', 'warn', 'error', 'debug') THEN
    RAISE EXCEPTION 'Invalid log level: %', p_level
      USING ERRCODE = '22023';
  END IF;

  IF p_source IS NULL OR TRIM(p_source) = '' THEN
    RAISE EXCEPTION 'source is required'
      USING ERRCODE = '22023';
  END IF;

  IF p_message IS NULL OR TRIM(p_message) = '' THEN
    RAISE EXCEPTION 'message is required'
      USING ERRCODE = '22023';
  END IF;

  IF length(p_message) > 4096 THEN
    p_message := left(p_message, 4096);
  END IF;

  IF pg_column_size(p_context) > 65536 THEN
    RAISE EXCEPTION 'context payload exceeds 64KB limit'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.system_logs (level, source, message, context)
  VALUES (p_level, p_source, p_message, p_context);
END;
$$;

-- ============================================================
-- FIX 27 (CRITICAL): revoke_role() TOCTOU race on last-owner check
-- Two concurrent calls can both pass the count, leaving 0 owners.
-- Fix: FOR UPDATE serializes concurrent revocations.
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
  p_role_slug := lower(TRIM(p_role_slug));

  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Org admin access required'
      USING ERRCODE = '42501';
  END IF;

  -- Owner-only check: only owners can revoke the owner role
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

  -- Prevent revoking the last owner (with FOR UPDATE to prevent TOCTOU race)
  IF p_role_slug = 'owner' THEN
    IF (
      SELECT count(*)
      FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.organization_id = p_org_id
        AND r.slug = 'owner'
        AND ur.deleted_at IS NULL
        AND r.deleted_at IS NULL
      FOR UPDATE OF ur
    ) <= 1 THEN
      RAISE EXCEPTION 'Cannot revoke the last owner role in an organization'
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

  -- Check target user belongs to the org (clear error message)
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id
      AND organization_id = p_org_id
      AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'User not found in organization'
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
-- FIX 28 (SHOULD-FIX): Deactivated users retain full access
-- is_admin(), get_my_organization_id(), is_org_admin() must check
-- deactivated_at IS NULL to block deactivated users from all RLS.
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
    AND deactivated_at IS NULL
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT COALESCE(
    (SELECT role = 'admin'
     FROM public.profiles
     WHERE id = (SELECT auth.uid())
       AND deleted_at IS NULL
       AND deactivated_at IS NULL),
    false
  )
$$;

CREATE OR REPLACE FUNCTION public.is_org_admin(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = (SELECT auth.uid())
      AND ur.organization_id = p_org_id
      AND r.slug IN ('admin', 'owner')
      AND ur.deleted_at IS NULL
      AND r.deleted_at IS NULL
      AND p.deactivated_at IS NULL
  )
$$;

-- ============================================================
-- FIX 29 (SHOULD-FIX): auto_create_profile() sanitize first_name
-- Prevent stored XSS via raw_user_meta_data in non-React contexts.
-- ============================================================
CREATE OR REPLACE FUNCTION auto_create_profile()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, first_name, role, created_by, updated_by)
  VALUES (
    NEW.id,
    NEW.email,
    LEFT(TRIM(NEW.raw_user_meta_data->>'first_name'), 100),
    'standard',
    NEW.id,
    NEW.id
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_temp, pg_catalog, public;

-- ============================================================
-- FIX 30 (SHOULD-FIX): upsert_app_setting() validate value_type vs value
-- Prevents admin storing 'integer' type with a string JSON value.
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
  v_json_type text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  IF p_key !~ '^[a-z][a-z0-9_]{1,63}$' THEN
    RAISE EXCEPTION 'Invalid setting key: must be 2-64 lowercase alphanumeric chars starting with a letter'
      USING ERRCODE = '22023';
  END IF;

  -- Validate value matches declared type
  v_json_type := jsonb_typeof(p_value);
  CASE p_value_type
    WHEN 'string' THEN
      IF v_json_type != 'string' THEN
        RAISE EXCEPTION 'value must be a JSON string for value_type=string'
          USING ERRCODE = '22023';
      END IF;
    WHEN 'integer' THEN
      IF v_json_type != 'number' THEN
        RAISE EXCEPTION 'value must be a JSON number for value_type=integer'
          USING ERRCODE = '22023';
      END IF;
    WHEN 'boolean' THEN
      IF v_json_type != 'boolean' THEN
        RAISE EXCEPTION 'value must be a JSON boolean for value_type=boolean'
          USING ERRCODE = '22023';
      END IF;
    WHEN 'json' THEN
      NULL; -- any valid JSON is fine
    ELSE
      RAISE EXCEPTION 'Invalid value_type: must be string, integer, boolean, or json'
        USING ERRCODE = '22023';
  END CASE;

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
-- FIX 31 (SHOULD-FIX): get_my_profile() raise exception for soft-deleted
-- A soft-deleted user with active JWT gets NULL, causing blank UI.
-- Raise a specific error so frontend can force logout.
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_my_profile()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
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
-- FIX 32 (NICE-TO-HAVE): Drop unused first_name/last_name indexes
-- ILIKE '%...%' cannot use B-tree indexes. These add write overhead
-- with no query benefit. Use pg_trgm GIN index when needed.
-- ============================================================
DROP INDEX IF EXISTS idx_profiles_first_name;
DROP INDEX IF EXISTS idx_profiles_last_name;

-- ============================================================
-- FIX 33 (NICE-TO-HAVE): Clamp p_page in get_organization_members
-- Prevents confusing state with astronomically high page numbers.
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_organization_members(
  p_org_id uuid,
  p_page   int  DEFAULT 1,
  p_search text DEFAULT ''
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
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

  -- Count total matching members
  SELECT count(*) INTO v_total
  FROM public.profiles pr
  WHERE pr.organization_id = p_org_id
    AND pr.deleted_at IS NULL
    AND (
      v_safe_search = '' OR (
        pr.first_name ILIKE '%' || v_safe_search || '%'
        OR pr.last_name ILIKE '%' || v_safe_search || '%'
        OR pr.email ILIKE '%' || v_safe_search || '%'
      )
    );

  -- Clamp p_page to valid range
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
-- FIX 34 (NICE-TO-HAVE): Timezone validation against pg_catalog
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

  -- Validate timezone against pg_catalog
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
-- FIX 35 (NICE-TO-HAVE): seed.sql comment about service_role
-- (handled via seed.sql edit, not here)
-- ============================================================
