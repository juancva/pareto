-- Add audit log calls to update_user_app_role and update_member_role.
-- P1-7: role mutations were mutating profiles without producing audit_logs rows,
-- making it impossible to trace who changed whom to what role.
-- Both functions are SECURITY DEFINER so log_audit_event role-check passes.

-- ── update_user_app_role ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION "public"."update_user_app_role"("p_user_id" "uuid", "p_new_role" "text") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_target_current_role text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  IF p_new_role NOT IN ('admin', 'standard') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: admin, standard', p_new_role
      USING ERRCODE = '22023';
  END IF;

  IF p_user_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Cannot change your own role'
      USING ERRCODE = '42501';
  END IF;

  IF p_new_role = 'standard' AND public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot demote the last active admin'
      USING ERRCODE = '42501';
  END IF;

  -- Read current role for audit before/after
  SELECT app_role INTO v_target_current_role
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL;

  -- Narrow bypass: app_role only. updated_by is not protected.
  PERFORM set_config('app.bypass_columns', 'app_role', true);

  UPDATE public.profiles
  SET app_role   = p_new_role,
      updated_by = (SELECT auth.uid())
  WHERE id = p_user_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    PERFORM set_config('app.bypass_columns', '', true);
    RAISE EXCEPTION 'User not found'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM set_config('app.bypass_columns', '', true);

  -- Audit: record who changed what role to what.
  PERFORM public.log_audit_event(
    p_user_id    => p_user_id,
    p_action     => 'profile.app_role.update',
    p_entity_type => 'profiles',
    p_entity_id  => p_user_id::text,
    p_before_data => jsonb_build_object('app_role', v_target_current_role),
    p_after_data  => jsonb_build_object('app_role', p_new_role)
  );

  RETURN json_build_object('id', p_user_id, 'app_role', p_new_role);
END;
$$;


-- ── update_member_role ──────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION "public"."update_member_role"("p_user_id" "uuid", "p_new_role" "text", "p_org_id" "uuid") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_caller_id uuid := (SELECT auth.uid());
  v_caller_org_role text;
  v_target_current_role text;
  v_result json;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF p_new_role NOT IN ('owner', 'admin', 'member') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: owner, admin, member', p_new_role
      USING ERRCODE = '22023';
  END IF;

  -- Caller must belong to the same org and have an admin/owner role there.
  SELECT org_role INTO v_caller_org_role
  FROM public.profiles
  WHERE id = v_caller_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL;

  IF v_caller_org_role IS NULL OR v_caller_org_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  -- Self-change prevention.
  IF p_user_id = v_caller_id THEN
    RAISE EXCEPTION 'Cannot change your own role' USING ERRCODE = '42501';
  END IF;

  -- Only owners can promote to owner.
  IF p_new_role = 'owner' AND v_caller_org_role <> 'owner' THEN
    RAISE EXCEPTION 'Only owners can promote to owner' USING ERRCODE = '42501';
  END IF;

  -- Lock target row + read current role.
  SELECT org_role INTO v_target_current_role
  FROM public.profiles
  WHERE id = p_user_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF v_target_current_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  -- Last-owner guard: cannot demote the last owner.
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

  -- No-op early return (no audit needed for no-ops).
  IF v_target_current_role = p_new_role THEN
    RETURN json_build_object(
      'id',              p_user_id,
      'org_role',        p_new_role,
      'organization_id', p_org_id
    );
  END IF;

  -- Narrow bypass: org_role only.
  PERFORM set_config('app.bypass_columns', 'org_role', true);

  UPDATE public.profiles
  SET org_role   = p_new_role,
      updated_at = now(),
      updated_by = v_caller_id
  WHERE id = p_user_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',              id,
    'org_role',        org_role,
    'organization_id', organization_id
  ) INTO v_result;

  PERFORM set_config('app.bypass_columns', '', true);

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Failed to update role' USING ERRCODE = 'P0002';
  END IF;

  -- Audit: record org role change with before/after.
  PERFORM public.log_audit_event(
    p_user_id    => p_user_id,
    p_action     => 'profile.org_role.update',
    p_entity_type => 'profiles',
    p_entity_id  => p_user_id::text,
    p_before_data => jsonb_build_object('org_role', v_target_current_role),
    p_after_data  => jsonb_build_object('org_role', p_new_role)
  );

  RETURN v_result;
END;
$$;
