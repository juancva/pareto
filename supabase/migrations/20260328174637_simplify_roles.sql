-- ============================================================
-- Simplify role system: inline org_role on profiles, drop junction tables
-- Collapses 3-table role system (profiles.role + roles + user_roles)
-- into 2 columns on profiles (app_role + org_role).
-- See ADR-0028 for rationale.
-- Risk: HIGH (drops 2 tables, rewrites 8 functions, creates 1 new function)
-- Depends on: 20260318151511_org_auto_create.sql, 20260316012633_review_round7_fixes.sql
-- ============================================================

-- ============================================================
-- 1. SCHEMA CHANGES
-- ============================================================

-- Rename app-level role column for clarity (disambiguates from org-level role)
ALTER TABLE public.profiles RENAME COLUMN role TO app_role;
-- CHECK constraint expression auto-updates to reference app_role

-- Add org-level role column (replaces user_roles junction table)
ALTER TABLE public.profiles ADD COLUMN org_role text NOT NULL DEFAULT 'member'
  CHECK (org_role IN ('owner', 'admin', 'member'));

-- Composite index for org-level role queries (get_organization_members, is_org_admin)
CREATE INDEX idx_profiles_org_role ON public.profiles(organization_id, org_role);

-- ============================================================
-- 2. FUNCTION REWRITES (before dropping tables they used to reference)
-- ============================================================

-- 2a. is_admin(): role -> app_role
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT COALESCE(
    (SELECT app_role = 'admin'
     FROM public.profiles
     WHERE id = (SELECT auth.uid())
       AND deleted_at IS NULL
       AND deactivated_at IS NULL),
    false
  )
$$;

-- 2b. is_org_admin(): query profiles.org_role directly (was 3-table JOIN on user_roles + roles + profiles)
CREATE OR REPLACE FUNCTION public.is_org_admin(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND organization_id = p_org_id
      AND org_role IN ('admin', 'owner')
      AND deleted_at IS NULL
      AND deactivated_at IS NULL
  )
$$;

-- 2c. auto_create_profile(): set org_role directly (no role lookup, no junction INSERT)
CREATE OR REPLACE FUNCTION auto_create_profile()
RETURNS TRIGGER AS $$
DECLARE
  v_org_id       uuid;
  v_display_name text;
BEGIN
  -- Sanitize: trim, cap at 85 chars so name + "'s organization" (15) fits in 100
  v_display_name := LEFT(TRIM(COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    split_part(NEW.email, '@', 1)
  )), 85);

  -- 1. Create personal organization
  INSERT INTO public.organizations (name, slug, is_name_custom, created_by, updated_by)
  VALUES (
    v_display_name || '''s organization',
    'org-' || gen_random_uuid()::text,
    false,
    NEW.id,
    NEW.id
  )
  RETURNING id INTO v_org_id;

  -- 2. Create profile linked to the new org (org_role = 'owner' directly, no junction table)
  INSERT INTO public.profiles (id, email, first_name, last_name, organization_id, app_role, org_role, created_by, updated_by)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'last_name'), ''),
    v_org_id,
    'standard',
    'owner',
    NEW.id,
    NEW.id
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_temp, pg_catalog, public;

COMMENT ON FUNCTION auto_create_profile() IS
  'Auto-creates organization and profile with owner role when a new auth.users row is inserted.';

-- 2d. get_my_profile(): app_role + org_role directly (no junction query)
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
    'organization_name',       o.name,
    'email',                   p.email,
    'first_name',              p.first_name,
    'last_name',               p.last_name,
    'avatar_url',              p.avatar_url,
    'timezone',                p.timezone,
    'app_role',                p.app_role,
    'is_active',               p.is_active,
    'onboarding_completed_at', p.onboarding_completed_at,
    'deactivated_at',          p.deactivated_at,
    'created_at',              p.created_at,
    'updated_at',              p.updated_at,
    'org_role',                p.org_role
  ) INTO v_result
  FROM public.profiles p
  LEFT JOIN public.organizations o ON o.id = p.organization_id AND o.deleted_at IS NULL
  WHERE p.id = (SELECT auth.uid())
    AND p.deleted_at IS NULL;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.get_my_profile() IS
  'Returns current user profile with organization name, app_role, and org_role.';

GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;

-- 2e. update_my_profile(): RETURNING uses app_role (body unchanged)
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
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_uid    uuid;
  v_result json;
BEGIN
  -- Explicit auth check (SECURITY DEFINER bypasses RLS)
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  -- Normalize inputs: trim + empty-to-NULL
  p_first_name := NULLIF(TRIM(p_first_name), '');
  p_last_name  := NULLIF(TRIM(p_last_name),  '');
  p_timezone   := NULLIF(TRIM(p_timezone),   '');

  -- Validate lengths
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
    updated_by = v_uid
  WHERE id = v_uid
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',                      id,
    'organization_id',         organization_id,
    'email',                   email,
    'first_name',              first_name,
    'last_name',               last_name,
    'avatar_url',              avatar_url,
    'timezone',                timezone,
    'app_role',                app_role,
    'is_active',               is_active,
    'onboarding_completed_at', onboarding_completed_at,
    'deactivated_at',          deactivated_at,
    'created_at',              created_at,
    'updated_at',              updated_at,
    'org_role',                org_role
  ) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  -- Auto-update org name when first_name changes (if not manually customized)
  IF p_first_name IS NOT NULL AND NOT p_clear_first_name THEN
    UPDATE public.organizations
    SET name = LEFT(p_first_name, 85) || '''s organization',
        updated_at = now(),
        updated_by = v_uid
    WHERE id = (SELECT organization_id FROM public.profiles WHERE id = v_uid AND deleted_at IS NULL)
      AND is_name_custom = false
      AND deleted_at IS NULL;
  END IF;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.update_my_profile(text, text, text, text, boolean, boolean, boolean, boolean) IS
  'Updates current user profile fields. Auto-updates org name on first_name change if not manually customized. SECURITY DEFINER to write organizations table.';

GRANT EXECUTE ON FUNCTION public.update_my_profile(text, text, text, text, boolean, boolean, boolean, boolean) TO authenticated;

-- 2f. get_organization_members(): org_role directly from profiles (no correlated subquery)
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
  -- Defense-in-depth: caller must belong to the target org
  IF (SELECT public.get_my_organization_id()) IS DISTINCT FROM p_org_id THEN
    RAISE EXCEPTION 'Not a member of this organization'
      USING ERRCODE = '42501';
  END IF;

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
    AND pr.deactivated_at IS NULL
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
          pr.org_role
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

GRANT EXECUTE ON FUNCTION public.get_organization_members(uuid, int, text) TO authenticated;

-- 2g. protect_profile_fields(): guard app_role + org_role (was just role)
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

  IF NEW.app_role IS DISTINCT FROM OLD.app_role THEN
    RAISE EXCEPTION 'Cannot change app_role'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.org_role IS DISTINCT FROM OLD.org_role THEN
    RAISE EXCEPTION 'Cannot change org_role'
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

-- 2h. NEW: update_member_role() replaces assign_role() + revoke_role()
CREATE OR REPLACE FUNCTION public.update_member_role(
  p_user_id   uuid,
  p_new_role  text,
  p_org_id    uuid
)
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_caller_role text;
  v_target_current_role text;
  v_result json;
BEGIN
  -- Normalize input
  p_new_role := lower(TRIM(p_new_role));

  -- Validate role value
  IF p_new_role NOT IN ('owner', 'admin', 'member') THEN
    RAISE EXCEPTION 'Invalid role: must be owner, admin, or member'
      USING ERRCODE = '22023';
  END IF;

  -- Defense-in-depth: caller must belong to the target org
  IF (SELECT public.get_my_organization_id()) IS DISTINCT FROM p_org_id THEN
    RAISE EXCEPTION 'Not a member of this organization'
      USING ERRCODE = '42501';
  END IF;

  -- Caller must be org admin or owner
  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Org admin access required'
      USING ERRCODE = '42501';
  END IF;

  -- Self-demotion guard: cannot change own role
  IF p_user_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Cannot change your own role'
      USING ERRCODE = '42501';
  END IF;

  -- Owner escalation: only owners can promote to owner
  IF p_new_role = 'owner' THEN
    SELECT org_role INTO v_caller_role
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND deleted_at IS NULL
      AND deactivated_at IS NULL
    FOR UPDATE;

    IF v_caller_role != 'owner' THEN
      RAISE EXCEPTION 'Only owners can assign the owner role'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Lock the target row to prevent concurrent modification
  SELECT org_role INTO v_target_current_role
  FROM public.profiles
  WHERE id = p_user_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL
    AND deactivated_at IS NULL
  FOR UPDATE;

  IF v_target_current_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization'
      USING ERRCODE = 'P0002';
  END IF;

  -- Last-owner guard: if demoting from owner, ensure at least one owner remains
  IF v_target_current_role = 'owner' AND p_new_role != 'owner' THEN
    IF (
      SELECT count(*)
      FROM public.profiles
      WHERE organization_id = p_org_id
        AND org_role = 'owner'
        AND deleted_at IS NULL
        AND deactivated_at IS NULL
      FOR UPDATE OF profiles
    ) <= 1 THEN
      RAISE EXCEPTION 'Cannot demote the last owner in an organization'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- No-op early return: skip UPDATE if role is already the requested value
  IF v_target_current_role = p_new_role THEN
    RETURN json_build_object(
      'id',              p_user_id,
      'org_role',        p_new_role,
      'organization_id', p_org_id
    );
  END IF;

  -- Temporarily bypass protect_profile_fields trigger (SECURITY DEFINER does not change the role GUC)
  PERFORM set_config('role', 'service_role', true);

  -- Apply the role change
  UPDATE public.profiles
  SET org_role = p_new_role,
      updated_at = now(),
      updated_by = (SELECT auth.uid())
  WHERE id = p_user_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',              id,
    'org_role',        org_role,
    'organization_id', organization_id
  ) INTO v_result;

  -- Restore the original role GUC
  PERFORM set_config('role', 'authenticated', true);

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Failed to update role'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.update_member_role(uuid, text, uuid) IS
  'Changes a member org-level role. Replaces assign_role + revoke_role. Safety: self-demotion guard, last-owner guard (FOR UPDATE), owner-only escalation.';

GRANT EXECUTE ON FUNCTION public.update_member_role(uuid, text, uuid) TO authenticated;

-- ============================================================
-- 3. DROP OLD FUNCTIONS (replaced by update_member_role)
-- ============================================================
DROP FUNCTION IF EXISTS public.assign_role(uuid, text, uuid);
DROP FUNCTION IF EXISTS public.revoke_role(uuid, text, uuid);

-- ============================================================
-- 4. DROP JUNCTION TABLES (CASCADE drops their RLS policies, triggers, indexes)
-- No production data exists in these tables.
-- ============================================================
DROP TABLE IF EXISTS public.user_roles CASCADE;
DROP TABLE IF EXISTS public.roles CASCADE;
