-- ============================================================
-- Restore security guards dropped during PG17 bypass_trigger migration
-- The 20260329021412 migration rewrote update_member_role() and
-- protect_profile_fields() but accidentally dropped critical guards.
-- Risk: HIGH (restores privilege escalation prevention)
-- ============================================================

-- 1. Restore protect_profile_fields with deleted_at/deleted_by/deactivated_at/deactivated_by guards
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_temp, pg_catalog, public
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

  RETURN NEW;
END;
$$;

-- 2. Restore update_member_role with all security guards + PG17-compatible bypass
CREATE OR REPLACE FUNCTION public.update_member_role(
  p_user_id  uuid,
  p_new_role text,
  p_org_id   uuid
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

  -- Custom GUC bypass (PG17 compatible, transaction-local)
  PERFORM set_config('app.bypass_trigger', 'true', true);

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

  PERFORM set_config('app.bypass_trigger', '', true);

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Failed to update role'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;
