-- replaces get_my_organizations from 20261228090835_give_each_organization_a_short_id.sql
CREATE OR REPLACE FUNCTION public.get_my_organizations()
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT COALESCE(
    json_agg(
      json_build_object('id', o.id, 'public_id', o.public_id, 'name', o.name, 'updated_at', o.updated_at, 'org_role', mine.org_role)
      ORDER BY lower(o.name), o.id
    ),
    '[]'::json
  )
  FROM public.my_memberships() mine
  JOIN public.organizations o ON o.id = mine.organization_id;
$function$;

DROP FUNCTION public.update_organization_name(uuid, text);

-- replaces update_organization_name from 20261227035001_resolve_the_app_actor.sql
CREATE FUNCTION public.update_organization_name(p_org_id uuid, p_name text, p_expected_updated_at timestamptz)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id  uuid := (SELECT public.get_my_actor_id());
  v_old_name   text;
  v_updated_at timestamptz;
BEGIN
  IF public.lock_organization_as_member(p_org_id) NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Org admin access required' USING ERRCODE = '42501';
  END IF;

  p_name := NULLIF(TRIM(p_name), '');
  IF p_name IS NULL OR length(p_name) < 2 OR length(p_name) > 100 THEN
    RAISE EXCEPTION 'Organization name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  SELECT name, updated_at INTO v_old_name, v_updated_at
  FROM public.organizations
  WHERE id = p_org_id AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organization not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_updated_at', v_updated_at)::text;
  END IF;

  IF v_old_name <> p_name THEN
    UPDATE public.organizations
    SET name = p_name,
        updated_by = v_caller_id
    WHERE id = p_org_id
    RETURNING updated_at INTO v_updated_at;

    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
    VALUES (
      v_caller_id,
      'organization.renamed',
      'organization',
      p_org_id::text,
      jsonb_build_object('name', v_old_name),
      jsonb_build_object('name', p_name)
    );
  END IF;

  RETURN json_build_object('id', p_org_id, 'name', p_name, 'updated_at', v_updated_at);
END;
$function$;
REVOKE ALL ON FUNCTION public.update_organization_name(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_organization_name(uuid, text, timestamptz) TO authenticated, service_role;
COMMENT ON FUNCTION public.update_organization_name(uuid, text, timestamptz) IS 'Renames an Organization and writes the audit row. It raises 40001 when the Organization changed after the caller loaded it.';

DROP FUNCTION public.update_member_role(uuid, text, uuid);

-- replaces update_member_role from 20261227035001_resolve_the_app_actor.sql
CREATE FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid, p_expected_role text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id   uuid := (SELECT public.get_my_actor_id());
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

  v_caller_role := public.lock_organization_as_member(p_org_id);
  IF v_caller_role NOT IN ('owner', 'admin') THEN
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

  IF v_target_role IS DISTINCT FROM p_expected_role THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_role', v_target_role)::text;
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
REVOKE ALL ON FUNCTION public.update_member_role(uuid, text, uuid, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_member_role(uuid, text, uuid, text) TO authenticated, service_role;
COMMENT ON FUNCTION public.update_member_role(uuid, text, uuid, text) IS 'Changes the Org Role of a member and writes the audit row, unless they already have that role. A membership has no updated_at, so its version is the role that the caller saw: it raises 40001 when the current one is another.';
