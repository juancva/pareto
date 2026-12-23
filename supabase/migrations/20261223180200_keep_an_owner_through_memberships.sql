CREATE FUNCTION public.has_other_active_owner(p_org_id uuid, p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.organization_id = p_org_id
      AND m.user_id <> p_user_id
      AND m.org_role = 'owner'
      AND m.deleted_at IS NULL
      AND p.is_active
      AND p.deactivated_at IS NULL
      AND p.deleted_at IS NULL
  )
$function$;

COMMENT ON FUNCTION public.has_other_active_owner(uuid, uuid) IS 'Lock the Organization first, in an earlier statement, or two owners who go at once each count the other.';

REVOKE ALL ON FUNCTION public.has_other_active_owner(uuid, uuid) FROM PUBLIC, anon, authenticated;

DROP TRIGGER keep_organization_owner_on_delete ON public.profiles;
DROP TRIGGER keep_organization_owner_on_deactivate ON public.profiles;

-- replaces keep_organization_owner from 20261222194419_count_deactivated_members_when_an_owner_goes.sql
CREATE OR REPLACE FUNCTION public.keep_organization_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_goes_for_good boolean := TG_OP = 'DELETE' OR NEW.deleted_at IS NOT NULL;
BEGIN
  PERFORM 1
  FROM public.organizations
  WHERE id IN (
    SELECT organization_id
    FROM public.organization_members
    WHERE user_id = OLD.id AND deleted_at IS NULL
  )
  ORDER BY id
  FOR NO KEY UPDATE;

  IF EXISTS (
    SELECT 1
    FROM public.organization_members mine
    CROSS JOIN LATERAL (
      SELECT count(*) AS members,
             count(*) FILTER (WHERE m.org_role = 'owner') AS owners,
             count(*) FILTER (WHERE p.deactivated_at IS NULL) AS active_members,
             count(*) FILTER (WHERE p.deactivated_at IS NULL AND m.org_role = 'owner') AS active_owners
      FROM public.organization_members m
      JOIN public.profiles p ON p.id = m.user_id AND p.deleted_at IS NULL
      WHERE m.organization_id = mine.organization_id
        AND m.user_id <> OLD.id
        AND m.deleted_at IS NULL
    ) others
    WHERE mine.user_id = OLD.id
      AND mine.org_role = 'owner'
      AND mine.deleted_at IS NULL
      AND (
        (OLD.deactivated_at IS NULL AND others.active_members > 0 AND others.active_owners = 0)
        OR (v_goes_for_good AND others.members > 0 AND others.owners = 0)
      )
  ) THEN
    RAISE EXCEPTION 'The organization still has members and this is its only owner'
      USING ERRCODE = 'ORG01';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

COMMENT ON FUNCTION public.keep_organization_owner() IS 'Refuses with ORG01 what would leave the active members of any of the person''s Organizations without an active owner. An owner who is deleted, hard or soft, cannot come back, so then deactivated members count too: one of them could be reactivated into an Organization without owner. Locks the Organizations first, in id order, like every function that changes a Membership.';

CREATE TRIGGER keep_organization_owner_on_delete
  BEFORE DELETE ON public.profiles
  FOR EACH ROW
  WHEN (OLD.deleted_at IS NULL)
  EXECUTE FUNCTION public.keep_organization_owner();

CREATE TRIGGER keep_organization_owner_on_deactivate
  BEFORE UPDATE OF deactivated_at, deleted_at ON public.profiles
  FOR EACH ROW
  WHEN (
    OLD.deleted_at IS NULL
    AND (NEW.deleted_at IS NOT NULL OR (OLD.deactivated_at IS NULL AND NEW.deactivated_at IS NOT NULL))
  )
  EXECUTE FUNCTION public.keep_organization_owner();

-- replaces update_member_role from 20261222173737_serialize_owner_changes.sql
CREATE OR REPLACE FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id   uuid := (SELECT auth.uid());
  v_caller_role text;
  v_target_role text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF p_new_role IS NULL OR p_new_role NOT IN ('owner', 'admin', 'member') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: owner, admin, member', p_new_role
      USING ERRCODE = '22023';
  END IF;

  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM public.organizations WHERE id = p_org_id FOR NO KEY UPDATE;

  v_caller_role := public.current_org_role(p_org_id);
  IF v_caller_role IS NULL OR v_caller_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  SELECT m.org_role INTO v_target_role
  FROM public.organization_members m
  JOIN public.profiles p ON p.id = m.user_id AND p.deleted_at IS NULL
  WHERE m.organization_id = p_org_id
    AND m.user_id = p_user_id
    AND m.deleted_at IS NULL;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF v_caller_role <> 'owner' AND (p_new_role = 'owner' OR v_target_role = 'owner' OR p_user_id = v_caller_id) THEN
    RAISE EXCEPTION 'Only owners can change an owner or their own role' USING ERRCODE = '42501';
  END IF;

  IF v_target_role <> p_new_role THEN
    IF v_target_role = 'owner' AND NOT public.has_other_active_owner(p_org_id, p_user_id) THEN
      RAISE EXCEPTION 'The organization needs another active owner first' USING ERRCODE = 'ORG01';
    END IF;

    UPDATE public.organization_members
    SET org_role = p_new_role
    WHERE organization_id = p_org_id
      AND user_id = p_user_id
      AND deleted_at IS NULL;

    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
    VALUES (
      v_caller_id,
      'organization.member_role_changed',
      'user',
      p_user_id::text,
      jsonb_build_object('org_role', v_target_role, 'org_id', p_org_id),
      jsonb_build_object('org_role', p_new_role, 'org_id', p_org_id)
    );
  END IF;

  RETURN json_build_object('id', p_user_id, 'org_role', p_new_role, 'organization_id', p_org_id);
END;
$function$;

CREATE FUNCTION public.remove_organization_member(p_org_id uuid, p_user_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id   uuid := (SELECT auth.uid());
  v_leaves      boolean := p_user_id = (SELECT auth.uid());
  v_caller_role text;
  v_target_role text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF NOT public.is_org_member(p_org_id) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM public.organizations WHERE id = p_org_id FOR NO KEY UPDATE;

  v_caller_role := public.current_org_role(p_org_id);
  IF v_caller_role IS NULL OR (NOT v_leaves AND v_caller_role NOT IN ('owner', 'admin')) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  SELECT org_role INTO v_target_role
  FROM public.organization_members
  WHERE organization_id = p_org_id
    AND user_id = p_user_id
    AND deleted_at IS NULL;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF v_target_role = 'owner' THEN
    IF v_caller_role <> 'owner' THEN
      RAISE EXCEPTION 'Only owners can remove an owner' USING ERRCODE = '42501';
    END IF;
    IF NOT public.has_other_active_owner(p_org_id, p_user_id) THEN
      RAISE EXCEPTION 'The organization needs another active owner first' USING ERRCODE = 'ORG01';
    END IF;
  END IF;

  UPDATE public.organization_members
  SET deleted_at = now(),
      deleted_by = v_caller_id
  WHERE organization_id = p_org_id
    AND user_id = p_user_id
    AND deleted_at IS NULL;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (
    v_caller_id,
    CASE WHEN v_leaves THEN 'organization.member_left' ELSE 'organization.member_removed' END,
    'user',
    p_user_id::text,
    jsonb_build_object('org_role', v_target_role, 'org_id', p_org_id),
    NULL
  );

  RETURN json_build_object('id', p_user_id, 'organization_id', p_org_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.remove_organization_member(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_organization_member(uuid, uuid) TO authenticated, service_role;
