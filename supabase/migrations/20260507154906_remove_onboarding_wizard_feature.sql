-- Remove Onboarding Wizard Feature
-- Drops: complete_onboarding() RPC, onboarding_completed_at column from profiles.
-- Recreates: get_my_profile(), update_my_profile(), protect_profile_fields()
-- without the removed field. Order matters: recreate functions before DROP COLUMN.

-- 0) Pre-flight check (run manually if needed):
--    SELECT view_name FROM information_schema.view_column_usage
--    WHERE column_name = 'onboarding_completed_at' AND table_name = 'profiles';
--    Expected: 0 rows.

-- 1) Drop complete_onboarding RPC (no callers after frontend removal)
DROP FUNCTION IF EXISTS public.complete_onboarding();


-- 2) Recreate get_my_profile without onboarding_completed_at
CREATE OR REPLACE FUNCTION "public"."get_my_profile"() RETURNS json
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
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

COMMENT ON FUNCTION "public"."get_my_profile"() IS 'Returns current user profile with organization name, app_role, and org_role.';


-- 3) Recreate update_my_profile without onboarding_completed_at in RETURNING
CREATE OR REPLACE FUNCTION "public"."update_my_profile"(
  "p_first_name" "text" DEFAULT NULL::"text",
  "p_last_name" "text" DEFAULT NULL::"text",
  "p_avatar_url" "text" DEFAULT NULL::"text",
  "p_timezone" "text" DEFAULT NULL::"text",
  "p_clear_first_name" boolean DEFAULT false,
  "p_clear_last_name" boolean DEFAULT false,
  "p_clear_avatar_url" boolean DEFAULT false,
  "p_clear_timezone" boolean DEFAULT false
) RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_uid    uuid;
  v_result json;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  p_first_name := NULLIF(TRIM(p_first_name), '');
  p_last_name  := NULLIF(TRIM(p_last_name),  '');
  p_timezone   := NULLIF(TRIM(p_timezone),   '');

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
    -- Storage path format: {uuid}/avatar.webp (no protocol, must contain /)
    IF p_avatar_url LIKE '%://%' OR position('/' in p_avatar_url) = 0 THEN
      RAISE EXCEPTION 'avatar_url must be a storage path (e.g., uuid/avatar.webp), not a full URL'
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
    'deactivated_at',          deactivated_at,
    'created_at',              created_at,
    'updated_at',              updated_at,
    'org_role',                org_role
  ) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;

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

COMMENT ON FUNCTION "public"."update_my_profile"(
  "p_first_name" "text", "p_last_name" "text", "p_avatar_url" "text", "p_timezone" "text",
  "p_clear_first_name" boolean, "p_clear_last_name" boolean,
  "p_clear_avatar_url" boolean, "p_clear_timezone" boolean
) IS 'Updates current user profile fields. Auto-updates org name on first_name change if not manually customized. SECURITY DEFINER to write organizations table.';


-- 4) Recreate protect_profile_fields without onboarding_completed_at guard
CREATE OR REPLACE FUNCTION "public"."protect_profile_fields"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
BEGIN
  -- Bypass for service_role (direct DB access) or app-level RPC bypass
  IF current_setting('role', true) = 'service_role'
     OR current_setting('app.bypass_trigger', true) = 'true' THEN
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

  IF NEW.deactivated_at IS DISTINCT FROM OLD.deactivated_at THEN
    RAISE EXCEPTION 'Cannot change deactivated_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deactivated_by IS DISTINCT FROM OLD.deactivated_by THEN
    RAISE EXCEPTION 'Cannot change deactivated_by'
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

  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot change created_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'Cannot change created_by'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION "public"."protect_profile_fields"() IS
  'Prevents non-service-role callers from modifying email, role, organization_id, is_active, deactivated_at/by, deleted_at/by, created_at/by on profiles.';


-- 5) Drop column (last, after all function dependencies removed)
ALTER TABLE public.profiles DROP COLUMN onboarding_completed_at;
