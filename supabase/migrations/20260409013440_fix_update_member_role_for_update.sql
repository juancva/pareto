-- Fix: remove invalid FOR UPDATE OF profiles inside COUNT(*) aggregate.
-- PostgreSQL does not allow FOR UPDATE with aggregate functions (0A000).
-- The target row is already locked by the SELECT ... FOR UPDATE on line 151
-- of the original function, so the COUNT query does not need row locking.
-- Pre-existing issue from 20260330160552_restore_security_guards.sql.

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
  -- Note: no FOR UPDATE here; the target row is already locked above,
  -- and COUNT(*) is incompatible with FOR UPDATE in PostgreSQL.
  IF v_target_current_role = 'owner' AND p_new_role != 'owner' THEN
    IF (
      SELECT count(*)
      FROM public.profiles
      WHERE organization_id = p_org_id
        AND org_role = 'owner'
        AND deleted_at IS NULL
        AND deactivated_at IS NULL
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
