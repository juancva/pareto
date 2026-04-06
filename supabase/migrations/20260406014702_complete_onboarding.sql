-- complete_onboarding()
-- SECURITY DEFINER: marks the calling user's onboarding as complete.
-- Bypasses protect_profile_fields() trigger using app.bypass_trigger GUC.
-- Idempotent: no-op if already completed.
CREATE OR REPLACE FUNCTION public.complete_onboarding()
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  -- Idempotent: if already completed, do nothing
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND onboarding_completed_at IS NOT NULL
  ) THEN
    RETURN;
  END IF;

  PERFORM set_config('app.bypass_trigger', 'true', true);

  UPDATE public.profiles
  SET onboarding_completed_at = now(),
      updated_by = v_uid
  WHERE id = v_uid
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    PERFORM set_config('app.bypass_trigger', '', true);
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM set_config('app.bypass_trigger', '', true);
END;
$$;

COMMENT ON FUNCTION public.complete_onboarding IS
  'Mark calling user onboarding as complete. SECURITY DEFINER with bypass_trigger GUC. Idempotent.';
