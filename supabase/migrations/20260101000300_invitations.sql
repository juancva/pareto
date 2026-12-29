CREATE TABLE public.organization_invitations (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid        NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email           text        NOT NULL CHECK (
                                email = lower(trim(email))
                                AND length(email) <= 254
                                AND email ~ '^[^@[:space:]<>,;"]+@[^@[:space:]<>,;"]+\.[^@[:space:]<>,;"]+$'
                              ),
  org_role        text        NOT NULL CHECK (org_role = ANY (public.org_roles_managed_by('owner'))),
  invited_by      uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  code_hash       bytea       NOT NULL UNIQUE,
  expires_at      timestamptz NOT NULL,
  accepted_at     timestamptz,
  revoked_at      timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (accepted_at IS NULL OR revoked_at IS NULL)
);
COMMENT ON TABLE public.organization_invitations IS 'RLS: no client policy; clients use the functions below. Each send is a row, so the sending limits count rows, and sending again closes the earlier one. The code of the link is kept only as a hash. Declining sets revoked_at too, and the Audit Log tells one from the other.';

CREATE UNIQUE INDEX organization_invitations_one_pending ON public.organization_invitations (organization_id, email)
  WHERE accepted_at IS NULL AND revoked_at IS NULL;
CREATE INDEX organization_invitations_invited_by ON public.organization_invitations (invited_by);
CREATE INDEX organization_invitations_sent_by_organization ON public.organization_invitations (organization_id, created_at);
CREATE INDEX organization_invitations_sent_to_address ON public.organization_invitations (email, created_at);

ALTER TABLE public.organization_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_invitations FORCE ROW LEVEL SECURITY;
GRANT ALL ON public.organization_invitations TO service_role;

CREATE FUNCTION public.is_open(p_invitation public.organization_invitations)
RETURNS boolean
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT p_invitation.accepted_at IS NULL AND p_invitation.revoked_at IS NULL AND p_invitation.expires_at > now()
$$;

CREATE FUNCTION public.can_be_used(p_invitation public.organization_invitations)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.is_open(p_invitation)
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
$$;
COMMENT ON FUNCTION public.can_be_used(public.organization_invitations) IS 'Whether an invitation is open, not expired, and from someone who can still give that role.';

CREATE FUNCTION public.my_open_invitation(p_code text)
RETURNS public.organization_invitations
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid        uuid := public.require_active_user();
  v_invitation public.organization_invitations;
BEGIN
  SELECT i.* INTO v_invitation
  FROM public.organization_invitations i
  WHERE i.code_hash = sha256(convert_to(p_code, 'UTF8'))
    AND public.can_be_used(i)
    AND public.has_other_active_owner(i.organization_id, v_uid);

  IF v_invitation.id IS NULL THEN
    RAISE EXCEPTION 'This invitation no longer works' USING ERRCODE = 'INV01';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = identity_private.supabase_subject(v_uid) AND email_confirmed_at IS NOT NULL AND lower(email) = v_invitation.email
  ) THEN
    RAISE EXCEPTION 'This invitation is for another address' USING ERRCODE = 'INV02';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.organization_members
    WHERE organization_id = v_invitation.organization_id
      AND user_id = v_uid
      AND deleted_at >= v_invitation.created_at
  ) THEN
    RAISE EXCEPTION 'This invitation no longer works' USING ERRCODE = 'INV01';
  END IF;

  RETURN v_invitation;
END;
$$;
COMMENT ON FUNCTION public.my_open_invitation(text) IS 'The only place that decides whether the caller can use an invitation: it can be used, it went to their confirmed address, and they did not leave after it was sent. Leaving also closes it through close_invitations_of_former_member, which cannot see an address the person had before.';

CREATE FUNCTION public.close_invitations_of_former_member()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE public.organization_invitations i
  SET revoked_at = now()
  FROM auth.users u
  WHERE u.id = identity_private.supabase_subject(NEW.user_id)
    AND u.email_confirmed_at IS NOT NULL
    AND i.email = lower(u.email)
    AND i.organization_id = NEW.organization_id
    AND i.accepted_at IS NULL
    AND i.revoked_at IS NULL;
  RETURN NULL;
END;
$$;
COMMENT ON FUNCTION public.close_invitations_of_former_member() IS 'Without it, a person removed from an Organization could return with an earlier invitation.';

CREATE TRIGGER close_invitations_of_former_member AFTER UPDATE OF deleted_at ON public.organization_members
  FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) EXECUTE FUNCTION public.close_invitations_of_former_member();

CREATE FUNCTION public.invite_to_organization(p_org_id uuid, p_email text, p_org_role text)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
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
  IF identity_private.usable_supabase_subject(v_caller_id) IS NULL THEN
    RAISE EXCEPTION 'Your own email must be confirmed before you invite' USING ERRCODE = '42501';
  END IF;

  IF p_org_role IS NULL OR p_org_role <> ALL (public.org_roles_managed_by('owner')) THEN
    RAISE EXCEPTION 'Invalid email or role' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_pending
  FROM public.organization_invitations
  WHERE organization_id = p_org_id AND email = v_email AND accepted_at IS NULL AND revoked_at IS NULL;

  IF p_org_role <> ALL (v_may_give) 
     OR (public.is_open(v_pending) AND v_pending.org_role <> ALL (v_may_give)) THEN
    RAISE EXCEPTION 'Your role cannot give or replace this role' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.organization_members m
    JOIN public.profiles p ON p.id = m.user_id AND p.deleted_at IS NULL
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
$$;
COMMENT ON FUNCTION public.invite_to_organization(uuid, text, text) IS 'Creates the invitation of an address, or replaces the pending one, and returns the code of its link, once. Called again it is a resend: the earlier link stops working. The caller may see the code without harm, because accepting needs a session whose confirmed address is the invited one. An address has a limit for each Organization below its limit for all of them, or one Organization could stop the others from inviting it.';
GRANT EXECUTE ON FUNCTION public.invite_to_organization(uuid, text, text) TO authenticated;

CREATE FUNCTION public.get_organization_invitations(p_org_id uuid)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT COALESCE(
      json_agg(
        json_build_object(
          'id', i.id,
          'email', i.email,
          'org_role', i.org_role,
          'expires_at', i.expires_at,
          'is_usable', public.can_be_used(i)
        )
        ORDER BY i.email
      ),
      '[]'::json
    )
    FROM public.organization_invitations i
    WHERE i.organization_id = p_org_id AND i.accepted_at IS NULL AND i.revoked_at IS NULL
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_organization_invitations(uuid) TO authenticated;

CREATE FUNCTION public.revoke_organization_invitation(p_org_id uuid, p_invitation_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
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
$$;
GRANT EXECUTE ON FUNCTION public.revoke_organization_invitation(uuid, uuid) TO authenticated;

CREATE FUNCTION public.get_my_invitation(p_code text)
RETURNS json
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT json_build_object(
    'organization_name', o.name,
    'org_role', i.org_role,
    'invited_by', p.email
  )
  FROM public.my_open_invitation(p_code) i
  JOIN public.organizations o ON o.id = i.organization_id
  JOIN public.profiles p ON p.id = i.invited_by;
$$;
GRANT EXECUTE ON FUNCTION public.get_my_invitation(text) TO authenticated;

CREATE FUNCTION public.answer_my_invitation(p_code text, p_accept boolean)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid        uuid := public.require_active_user();
  v_invitation public.organization_invitations := public.my_open_invitation(p_code);
  v_joined     boolean := false;
BEGIN
  IF p_accept IS NULL THEN
    RAISE EXCEPTION 'Accept or decline' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.organizations WHERE id = v_invitation.organization_id FOR NO KEY UPDATE;
  PERFORM 1 FROM public.profiles WHERE id = v_uid FOR NO KEY UPDATE;
  v_invitation := public.my_open_invitation(p_code);

  UPDATE public.organization_invitations
  SET accepted_at = CASE WHEN p_accept THEN now() END,
      revoked_at  = CASE WHEN p_accept THEN NULL ELSE now() END
  WHERE id = v_invitation.id;

  IF p_accept THEN
    INSERT INTO public.organization_members (organization_id, user_id, org_role)
    VALUES (v_invitation.organization_id, v_uid, v_invitation.org_role)
    ON CONFLICT (organization_id, user_id) WHERE deleted_at IS NULL DO NOTHING
    RETURNING true INTO v_joined;
  END IF;

  IF v_joined OR NOT p_accept THEN
    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
    VALUES (
      v_uid,
      CASE WHEN p_accept THEN 'organization.member_joined' ELSE 'organization.invitation_declined' END,
      'organization',
      v_invitation.organization_id::text,
      NULL,
      jsonb_build_object('invitation_id', v_invitation.id, 'org_role', v_invitation.org_role)
    );
  END IF;

  RETURN CASE WHEN p_accept THEN
    (SELECT public_id FROM public.organizations WHERE id = v_invitation.organization_id)
  END;
END;
$$;
COMMENT ON FUNCTION public.answer_my_invitation(text, boolean) IS 'Accepts or declines, and returns the public ID of the Organization joined. It locks the Organization and then the Profile, in the order of a deactivation, and checks both again: a deactivation at the same moment would not see the new Membership and could leave the Organization without an active owner. A current Member keeps their Org Role.';
GRANT EXECUTE ON FUNCTION public.answer_my_invitation(text, boolean) TO authenticated;

CREATE FUNCTION public.purge_organization_invitations()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  DELETE FROM public.organization_invitations
  WHERE COALESCE(accepted_at, revoked_at, expires_at) < now() - interval '90 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
COMMENT ON FUNCTION public.purge_organization_invitations() IS 'Each invitation keeps the address of someone who may have no account. The Audit Log keeps the evidence, without the address.';
GRANT EXECUTE ON FUNCTION public.purge_organization_invitations() TO service_role;
