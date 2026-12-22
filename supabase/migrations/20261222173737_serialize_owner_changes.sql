-- replaces update_member_role from 20261222045500_close_permission_and_retention_gaps.sql
CREATE OR REPLACE FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id           uuid := (SELECT auth.uid());
  v_caller_org_role     text;
  v_target_current_role text;
  v_result              json;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF p_new_role NOT IN ('owner', 'admin', 'member') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: owner, admin, member', p_new_role
      USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.organizations WHERE id = p_org_id FOR NO KEY UPDATE;

  SELECT org_role INTO v_caller_org_role
  FROM public.profiles
  WHERE id = v_caller_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL
    AND deactivated_at IS NULL;

  IF v_caller_org_role IS NULL OR v_caller_org_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  IF p_user_id = v_caller_id THEN
    RAISE EXCEPTION 'Cannot change your own role' USING ERRCODE = '42501';
  END IF;

  IF p_new_role = 'owner' AND v_caller_org_role <> 'owner' THEN
    RAISE EXCEPTION 'Only owners can promote to owner' USING ERRCODE = '42501';
  END IF;

  SELECT org_role INTO v_target_current_role
  FROM public.profiles
  WHERE id = p_user_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF v_target_current_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF v_target_current_role = 'owner' AND p_new_role <> 'owner' THEN
    IF v_caller_org_role <> 'owner' THEN
      RAISE EXCEPTION 'Only owners can demote an owner' USING ERRCODE = '42501';
    END IF;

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

  IF v_target_current_role = p_new_role THEN
    RETURN json_build_object(
      'id',              p_user_id,
      'org_role',        p_new_role,
      'organization_id', p_org_id
    );
  END IF;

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

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    v_caller_id,
    'user.role_changed',
    'user',
    p_user_id::text,
    jsonb_build_object('org_role', v_target_current_role, 'org_id', p_org_id),
    jsonb_build_object('org_role', p_new_role)
  );

  RETURN v_result;
END;
$function$;
