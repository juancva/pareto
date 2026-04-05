-- ============================================================
-- Security fixes for deactivate_my_account():
--   1. Add IF NOT FOUND check (RLS silent failure prevention)
--   2. Revoke is_last_active_admin from authenticated
--      (helper only needed by SECURITY DEFINER functions that
--       already execute as the owner role)
-- Risk: SAFE (function replacement + revoke only)
-- Depends on: 20260329014925_admin_rpcs.sql
-- ============================================================

-- Fix 1: Revoke is_last_active_admin from authenticated role.
-- All callers are SECURITY DEFINER functions that run as owner (postgres),
-- so no explicit grant is needed. The previous GRANT exposed org structure info.
REVOKE ALL ON FUNCTION public.is_last_active_admin(uuid) FROM authenticated;

-- Fix 2: deactivate_my_account() with IF NOT FOUND guard.
-- Prevents silent success when RLS blocks the UPDATE (returns 0 rows).
CREATE OR REPLACE FUNCTION public.deactivate_my_account()
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_uid uuid;
BEGIN
  -- Auth guard
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  -- Last-admin guard
  IF public.is_last_active_admin(v_uid) THEN
    RAISE EXCEPTION 'Cannot deactivate: you are the last active admin'
      USING ERRCODE = '42501';
  END IF;

  -- Bypass protect_profile_fields() trigger for is_active change
  -- set_config(..., true) is transaction-local: rolls back on exception
  PERFORM set_config('role', 'service_role', true);

  UPDATE public.profiles
  SET is_active       = false,
      deactivated_at  = now(),
      deactivated_by  = v_uid,
      updated_by      = v_uid
  WHERE id = v_uid
    AND is_active = true
    AND deleted_at IS NULL;

  -- Guard: if 0 rows updated, profile was not found or already deactivated
  IF NOT FOUND THEN
    PERFORM set_config('role', 'authenticated', true);
    RAISE EXCEPTION 'Account not found or already deactivated'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM set_config('role', 'authenticated', true);
END;
$$;

COMMENT ON FUNCTION public.deactivate_my_account() IS
  'Self-deactivates the current user account. Blocks if caller is the last active admin. SECURITY DEFINER with set_config bypass for is_active. Raises P0002 if profile not found or already deactivated.';

REVOKE ALL ON FUNCTION public.deactivate_my_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.deactivate_my_account() TO authenticated;
