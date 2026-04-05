-- Purpose: Add brand_settings JSONB column to organizations and RPC to update it.
-- Phase 19 (PKO-229): App Settings brand customization.

-- 1. Add column
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS brand_settings jsonb;

COMMENT ON COLUMN public.organizations.brand_settings IS
  'Brand customization (primary color, font, radius, app name, logo path). Managed via admin App Settings.';

-- 2. RPC: update_brand_settings
-- SECURITY DEFINER because only admins should update org settings.
-- Validates caller is admin before writing.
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

  -- Admin-only
  IF v_app_role <> 'admin' THEN
    RAISE EXCEPTION 'Only admins can update brand settings'
      USING ERRCODE = '42501';
  END IF;

  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'No organization associated with this account'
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

-- Grant to authenticated users (RPC enforces admin check internally)
GRANT EXECUTE ON FUNCTION public.update_brand_settings(jsonb) TO authenticated;

COMMENT ON FUNCTION public.update_brand_settings(jsonb) IS
  'Update brand settings (color, font, radius, name, logo) for the caller''s organization. Admin-only.';
