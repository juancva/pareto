-- ============================================================
-- Org auto-create on signup with smart naming
-- Creates a personal organization for each new user, auto-updates
-- org name when first_name changes (until user manually renames).
-- Risk: MEDIUM (rewrites trigger, changes function security level)
-- ============================================================

-- ============================================================
-- 1a. Add is_name_custom flag to organizations
-- false = auto-generated name (updates with first_name)
-- true = user manually set it (locked forever)
-- ============================================================
ALTER TABLE public.organizations
  ADD COLUMN is_name_custom boolean NOT NULL DEFAULT false;

-- ============================================================
-- 1b. Rewrite auto_create_profile() trigger
-- Now creates: org → profile → owner role assignment
-- ============================================================
CREATE OR REPLACE FUNCTION auto_create_profile()
RETURNS TRIGGER AS $$
DECLARE
  v_org_id        uuid;
  v_owner_role_id uuid;
  v_display_name  text;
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

  -- 2. Create profile linked to the new org
  INSERT INTO public.profiles (id, email, first_name, last_name, organization_id, role, created_by, updated_by)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'last_name'), ''),
    v_org_id,
    'standard',
    NEW.id,
    NEW.id
  );

  -- 3. Assign owner role (fixes pre-existing NOT NULL violation on organization_id)
  SELECT id INTO v_owner_role_id
  FROM public.roles
  WHERE slug = 'owner' AND deleted_at IS NULL;

  IF v_owner_role_id IS NULL THEN
    RAISE EXCEPTION 'Missing owner role in seed data — run supabase db reset'
      USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.user_roles (user_id, role_id, organization_id, created_by, updated_by)
  VALUES (NEW.id, v_owner_role_id, v_org_id, NEW.id, NEW.id);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_temp, pg_catalog, public;

COMMENT ON FUNCTION auto_create_profile() IS
  'Auto-creates organization, profile, and owner role when a new auth.users row is inserted.';

-- ============================================================
-- 1c. Rewrite update_my_profile() — now SECURITY DEFINER
-- Adds auto-update of org name when first_name changes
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

-- ============================================================
-- 1d. New RPC: update_my_organization_name()
-- Manually set org name and lock it (is_name_custom = true)
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_my_organization_name(p_name text)
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_uid       uuid;
  v_is_active boolean;
  v_result    json;
BEGIN
  -- Explicit auth check (SECURITY DEFINER bypasses RLS)
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  -- Check active status
  SELECT is_active INTO v_is_active
  FROM public.profiles
  WHERE id = v_uid AND deleted_at IS NULL;

  IF NOT COALESCE(v_is_active, false) THEN
    RAISE EXCEPTION 'Account is deactivated'
      USING ERRCODE = '28000';
  END IF;

  -- Validate name
  p_name := NULLIF(TRIM(p_name), '');
  IF p_name IS NULL OR length(p_name) < 2 OR length(p_name) > 100 THEN
    RAISE EXCEPTION 'Organization name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.organizations
  SET name = p_name,
      is_name_custom = true,
      updated_at = now(),
      updated_by = v_uid
  WHERE id = (SELECT organization_id FROM public.profiles WHERE id = v_uid AND deleted_at IS NULL)
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',             id,
    'name',           name,
    'slug',           slug,
    'is_name_custom', is_name_custom
  ) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Organization not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.update_my_organization_name(text) IS
  'Manually set organization name and lock auto-naming. Consumer: org settings form.';

GRANT EXECUTE ON FUNCTION public.update_my_organization_name(text) TO authenticated;

-- ============================================================
-- 1e. Enhance get_my_profile() — add organization_name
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
    'organization_name',       o.name,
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
  'Returns current user profile with organization name and org role slugs array.';

GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;

-- ============================================================
-- Rollback
-- ============================================================
-- DROP FUNCTION IF EXISTS public.update_my_organization_name(text);
-- Then restore previous versions of auto_create_profile, update_my_profile, get_my_profile
-- ALTER TABLE public.organizations DROP COLUMN IF EXISTS is_name_custom;
