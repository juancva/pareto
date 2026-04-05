-- Purpose: Add JSONB shape validation to update_brand_settings RPC.
-- Prevents arbitrary JSON from being stored in brand_settings column.
-- Critical fix: previously accepted any valid JSON without schema checks.

CREATE OR REPLACE FUNCTION public.update_brand_settings(p_brand_settings jsonb)
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_uid       uuid;
  v_app_role  text;
  v_org_id    uuid;
  v_result    json;
BEGIN
  -- Auth check
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  -- Fetch role and org
  SELECT app_role, organization_id
    INTO v_app_role, v_org_id
    FROM public.profiles
   WHERE id = v_uid
     AND deleted_at IS NULL
     AND is_active = true;

  IF v_app_role IS NULL THEN
    RAISE EXCEPTION 'Account not found or deactivated'
      USING ERRCODE = '28000';
  END IF;

  IF v_app_role <> 'admin' THEN
    RAISE EXCEPTION 'Only admins can update brand settings'
      USING ERRCODE = '42501';
  END IF;

  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'No organization associated with this account'
      USING ERRCODE = '22023';
  END IF;

  -- Validate JSONB shape: required keys must exist
  IF NOT (
    p_brand_settings ? 'appName'
    AND p_brand_settings ? 'primaryColor'
    AND p_brand_settings ? 'fontFamily'
    AND p_brand_settings ? 'borderRadius'
  ) THEN
    RAISE EXCEPTION 'Missing required keys: appName, primaryColor, fontFamily, borderRadius'
      USING ERRCODE = '22023';
  END IF;

  -- Validate types and ranges
  IF jsonb_typeof(p_brand_settings -> 'appName') <> 'string'
     OR length(p_brand_settings ->> 'appName') < 1
     OR length(p_brand_settings ->> 'appName') > 100
  THEN
    RAISE EXCEPTION 'appName must be a string between 1 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_brand_settings -> 'primaryColor') <> 'string'
     OR (p_brand_settings ->> 'primaryColor') !~ '^#[0-9a-fA-F]{6}$'
  THEN
    RAISE EXCEPTION 'primaryColor must be a hex color (e.g., #3B82F6)'
      USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_brand_settings -> 'fontFamily') <> 'string'
     OR length(p_brand_settings ->> 'fontFamily') < 1
  THEN
    RAISE EXCEPTION 'fontFamily must be a non-empty string'
      USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_brand_settings -> 'borderRadius') <> 'number'
     OR (p_brand_settings -> 'borderRadius')::numeric < 0
     OR (p_brand_settings -> 'borderRadius')::numeric > 16
  THEN
    RAISE EXCEPTION 'borderRadius must be a number between 0 and 16'
      USING ERRCODE = '22023';
  END IF;

  -- logoPath is optional; validate if present
  IF p_brand_settings ? 'logoPath'
     AND jsonb_typeof(p_brand_settings -> 'logoPath') <> 'string'
     AND jsonb_typeof(p_brand_settings -> 'logoPath') <> 'null'
  THEN
    RAISE EXCEPTION 'logoPath must be a string or null'
      USING ERRCODE = '22023';
  END IF;

  -- Update brand settings
  UPDATE public.organizations
     SET brand_settings = p_brand_settings,
         updated_at = now(),
         updated_by = v_uid
   WHERE id = v_org_id
     AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',             id,
    'name',           name,
    'brand_settings', brand_settings
  ) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Organization not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.update_brand_settings(jsonb) IS
  'Update brand settings with JSONB shape validation. Admin-only.';
