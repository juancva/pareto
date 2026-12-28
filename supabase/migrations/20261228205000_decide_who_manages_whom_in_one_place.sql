CREATE FUNCTION public.org_roles_managed_by(p_org_role text)
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT CASE p_org_role
    WHEN 'owner' THEN ARRAY['owner', 'admin', 'member']
    WHEN 'admin' THEN ARRAY['admin', 'member']
    ELSE '{}'
  END
$function$;
REVOKE EXECUTE ON FUNCTION public.org_roles_managed_by(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.org_roles_managed_by(text) TO service_role;

ALTER TABLE public.organization_members
  DROP CONSTRAINT organization_members_org_role_check,
  ADD CONSTRAINT organization_members_org_role_check
    CHECK (org_role = ANY (public.org_roles_managed_by('owner')));
ALTER TABLE public.organization_invitations
  DROP CONSTRAINT organization_invitations_org_role_check,
  ADD CONSTRAINT organization_invitations_org_role_check
    CHECK (org_role = ANY (public.org_roles_managed_by('owner')));

CREATE FUNCTION public.lock_organization_as_manager(p_org_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_org_role text := public.lock_organization_as_member(p_org_id);
BEGIN
  IF public.org_roles_managed_by(v_org_role) = '{}' THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;
  RETURN v_org_role;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.lock_organization_as_manager(uuid) FROM PUBLIC, anon, authenticated;

-- replaces is_org_admin from 20261223180000_let_a_person_belong_to_several_organizations.sql
CREATE OR REPLACE FUNCTION public.is_org_admin(p_org_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.my_memberships()
    WHERE organization_id = p_org_id AND public.org_roles_managed_by(org_role) <> '{}'
  )
$function$;

-- replaces can_be_used from 20261227035001_resolve_the_app_actor.sql
CREATE OR REPLACE FUNCTION public.can_be_used(p_invitation public.organization_invitations)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT p_invitation.accepted_at IS NULL
    AND p_invitation.revoked_at IS NULL
    AND p_invitation.expires_at > now()
    AND EXISTS (
      SELECT 1
      FROM public.organizations o
      JOIN public.organization_members inviter
        ON inviter.organization_id = o.id
       AND inviter.user_id = p_invitation.invited_by
       AND inviter.deleted_at IS NULL
       AND p_invitation.org_role = ANY (public.org_roles_managed_by(inviter.org_role))
      JOIN public.profiles p ON p.id = inviter.user_id AND p.is_active AND p.deleted_at IS NULL
      WHERE o.id = p_invitation.organization_id AND o.deleted_at IS NULL
        AND identity_private.usable_supabase_subject(inviter.user_id) IS NOT NULL
    );
$function$;

-- replaces invite_to_organization from 20261227035001_resolve_the_app_actor.sql
CREATE OR REPLACE FUNCTION public.invite_to_organization(p_org_id uuid, p_email text, p_org_role text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  c_hourly_sends                    constant int := 20;
  c_daily_sends_to_address          constant int := 3;
  c_daily_sends_to_address_from_all constant int := 10;
  v_caller_id   uuid := public.require_active_user();
  v_may_give    text[] := public.org_roles_managed_by(public.lock_organization_as_manager(p_org_id));
  v_email       text := lower(trim(p_email));
  v_code        text := encode(extensions.gen_random_bytes(32), 'hex');
  v_pending     public.organization_invitations;
  v_invitation  public.organization_invitations;
  v_sends_today int;
  v_sends_today_from_all int;
BEGIN
  IF p_org_role IS NULL OR p_org_role <> ALL (public.org_roles_managed_by('owner')) THEN
    RAISE EXCEPTION 'Invalid email or role' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_pending
  FROM public.organization_invitations
  WHERE organization_id = p_org_id AND email = v_email AND accepted_at IS NULL AND revoked_at IS NULL;

  IF p_org_role <> ALL (v_may_give) OR v_pending.org_role <> ALL (v_may_give) THEN
    RAISE EXCEPTION 'Your role cannot give or replace this role' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.organization_members m
    JOIN public.profiles p ON p.id = m.user_id AND p.is_active AND p.deleted_at IS NULL
    JOIN auth.users u ON u.id = identity_private.supabase_subject(m.user_id)
    WHERE m.organization_id = p_org_id AND m.deleted_at IS NULL
      AND u.email_confirmed_at IS NOT NULL AND lower(u.email) = v_email
  ) THEN
    RAISE EXCEPTION 'This person is already a member' USING ERRCODE = 'INV03';
  END IF;

  IF (
    SELECT count(*)
    FROM public.organization_invitations
    WHERE organization_id = p_org_id AND created_at > now() - interval '1 hour'
  ) >= c_hourly_sends THEN
    RAISE EXCEPTION 'Too many invitations' USING ERRCODE = 'INV04';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('invitation:' || v_email, 0));
  SELECT count(*) FILTER (WHERE organization_id = p_org_id), count(*)
  INTO v_sends_today, v_sends_today_from_all
  FROM public.organization_invitations
  WHERE email = v_email AND created_at > now() - interval '1 day';
  IF v_sends_today >= c_daily_sends_to_address
    OR v_sends_today_from_all >= c_daily_sends_to_address_from_all THEN
    RAISE EXCEPTION 'Too many invitations to this address' USING ERRCODE = 'INV05';
  END IF;

  UPDATE public.organization_invitations SET revoked_at = now() WHERE id = v_pending.id;

  INSERT INTO public.organization_invitations
    (organization_id, email, org_role, invited_by, code_hash, expires_at, created_at)
  VALUES
    (p_org_id, v_email, p_org_role, v_caller_id, sha256(convert_to(v_code, 'UTF8')), now() + interval '7 days', clock_timestamp())
  RETURNING * INTO v_invitation;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (
    v_caller_id,
    'organization.invitation_created',
    'organization',
    p_org_id::text,
    NULL,
    jsonb_build_object('invitation_id', v_invitation.id, 'org_role', p_org_role)
  );

  RETURN json_build_object(
    'id', v_invitation.id,
    'email', v_email,
    'code', v_code,
    'expires_at', v_invitation.expires_at,
    'organization_name', (SELECT name FROM public.organizations WHERE id = p_org_id)
  );
EXCEPTION WHEN check_violation OR not_null_violation THEN
  RAISE EXCEPTION 'Invalid email or role' USING ERRCODE = '22023';
END;
$function$;

-- replaces revoke_organization_invitation from 20261224003324_invite_people_to_an_organization.sql
CREATE OR REPLACE FUNCTION public.revoke_organization_invitation(p_org_id uuid, p_invitation_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id   uuid := public.require_active_user();
  v_caller_role text := public.lock_organization_as_manager(p_org_id);
  v_org_role    text;
BEGIN
  SELECT org_role INTO v_org_role
  FROM public.organization_invitations
  WHERE id = p_invitation_id
    AND organization_id = p_org_id
    AND accepted_at IS NULL
    AND revoked_at IS NULL;

  IF v_org_role IS NULL THEN
    RAISE EXCEPTION 'Invitation not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_org_role <> ALL (public.org_roles_managed_by(v_caller_role)) THEN
    RAISE EXCEPTION 'Your role cannot revoke an invitation for this role' USING ERRCODE = '42501';
  END IF;

  UPDATE public.organization_invitations SET revoked_at = now() WHERE id = p_invitation_id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (
    v_caller_id,
    'organization.invitation_revoked',
    'organization',
    p_org_id::text,
    jsonb_build_object('invitation_id', p_invitation_id, 'org_role', v_org_role),
    NULL
  );
END;
$function$;

-- replaces remove_organization_member from 20261228203300_write_every_public_id_one_way.sql
CREATE OR REPLACE FUNCTION public.remove_organization_member(p_org_id uuid, p_user_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id   uuid := (SELECT public.get_my_actor_id());
  v_leaves      boolean := p_user_id IS NOT DISTINCT FROM (SELECT public.get_my_actor_id());
  v_caller_role text;
  v_target_role text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF v_leaves THEN
    v_caller_role := public.lock_organization_as_member(p_org_id);
  ELSE
    v_caller_role := public.lock_organization_as_manager(p_org_id);
  END IF;

  SELECT org_role INTO v_target_role
  FROM public.organization_members
  WHERE organization_id = p_org_id
    AND user_id = p_user_id
    AND deleted_at IS NULL;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_leaves AND v_target_role <> ALL (public.org_roles_managed_by(v_caller_role)) THEN
    RAISE EXCEPTION 'Your role cannot remove a person with this role' USING ERRCODE = '42501';
  END IF;
  IF v_target_role = 'owner' AND NOT public.has_other_active_owner(p_org_id, p_user_id) THEN
    RAISE EXCEPTION 'The organization needs another active owner first' USING ERRCODE = 'ORG01';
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
    jsonb_build_object('org_role', v_target_role, 'org_id', (SELECT public_id FROM public.organizations WHERE id = p_org_id)),
    NULL
  );

  RETURN json_build_object('id', p_user_id, 'organization_id', p_org_id);
END;
$function$;

-- replaces update_member_role from 20261228203300_write_every_public_id_one_way.sql
CREATE OR REPLACE FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid, p_expected_role text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id   uuid := (SELECT public.get_my_actor_id());
  v_caller_role text;
  v_may_give    text[];
  v_target_role text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF p_new_role IS NULL OR p_new_role <> ALL (public.org_roles_managed_by('owner')) THEN
    RAISE EXCEPTION 'Invalid role: %', p_new_role
      USING ERRCODE = '22023';
  END IF;

  v_caller_role := public.lock_organization_as_manager(p_org_id);
  v_may_give := public.org_roles_managed_by(v_caller_role);

  SELECT m.org_role INTO v_target_role
  FROM public.organization_members m
  JOIN public.profiles p ON p.id = m.user_id AND p.deleted_at IS NULL
  WHERE m.organization_id = p_org_id
    AND m.user_id = p_user_id
    AND m.deleted_at IS NULL;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF p_new_role <> ALL (v_may_give) OR v_target_role <> ALL (v_may_give)
     OR (p_user_id = v_caller_id AND v_caller_role <> 'owner') THEN
    RAISE EXCEPTION 'Your role cannot make this change' USING ERRCODE = '42501';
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
      jsonb_build_object('org_role', v_target_role, 'org_id', (SELECT public_id FROM public.organizations WHERE id = p_org_id)),
      jsonb_build_object('org_role', p_new_role, 'org_id', (SELECT public_id FROM public.organizations WHERE id = p_org_id))
    );
  END IF;

  RETURN json_build_object('id', p_user_id, 'org_role', p_new_role, 'organization_id', p_org_id);
END;
$function$;

-- replaces update_organization_name from 20261228193100_refuse_stale_organization_edits.sql
CREATE OR REPLACE FUNCTION public.update_organization_name(p_org_id uuid, p_name text, p_expected_updated_at timestamp with time zone)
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
  PERFORM public.lock_organization_as_manager(p_org_id);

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

-- replaces who_hears_about_organization_invitations from 20261228032300_tell_the_right_people_about_each_change.sql
CREATE OR REPLACE FUNCTION public.who_hears_about_organization_invitations(p_changed public.organization_invitations[])
 RETURNS TABLE(person_id uuid, is_public boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  WITH changed AS (
    SELECT organization_id, email FROM unnest(p_changed) WHERE accepted_at IS NULL AND revoked_at IS NULL
  )
  SELECT person.id, false
  FROM (
    SELECT m.user_id AS id
    FROM changed
    JOIN public.organization_members m
      ON m.organization_id = changed.organization_id AND public.org_roles_managed_by(m.org_role) <> '{}' AND m.deleted_at IS NULL
    UNION
    SELECT invited.id FROM changed JOIN public.profiles invited ON invited.email = changed.email
  ) recipient
  JOIN public.profiles person ON person.id = recipient.id AND person.is_active AND person.deleted_at IS NULL;
$function$;

DROP FUNCTION public.lock_organization_to_invite(uuid);
