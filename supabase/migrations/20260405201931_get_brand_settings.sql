-- Purpose: RPC to read brand_settings for the caller's organization.
-- Companion to update_brand_settings (20260405201547).

CREATE OR REPLACE FUNCTION public.get_my_brand_settings()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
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

  SELECT json_build_object(
    'brand_settings', o.brand_settings
  )
    INTO v_result
    FROM public.organizations o
    JOIN public.profiles p ON p.organization_id = o.id
   WHERE p.id = v_uid
     AND p.deleted_at IS NULL
     AND p.is_active = true
     AND o.deleted_at IS NULL;

  IF v_result IS NULL THEN
    RETURN json_build_object('brand_settings', NULL);
  END IF;

  RETURN v_result;
END;
$$;

-- Intentionally grants access to all authenticated users (not admin-only).
-- Any user can read their org's brand settings for theming/UI display.
GRANT EXECUTE ON FUNCTION public.get_my_brand_settings() TO authenticated;

COMMENT ON FUNCTION public.get_my_brand_settings() IS
  'Return brand_settings JSONB for the caller''s organization. Authenticated users only.';
