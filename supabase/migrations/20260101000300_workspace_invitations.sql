CREATE DOMAIN private.email_address AS text CHECK (
  VALUE = lower(trim(VALUE))
  AND length(VALUE) <= 254
  AND VALUE ~ '^[^@[:space:]<>,;"]+@[^@[:space:]<>,;"]+\.[^@[:space:]<>,;"]+$'
);

CREATE TABLE public.workspace_invitations (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id   uuid        NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  email          private.email_address NOT NULL,
  workspace_role text        NOT NULL CHECK (workspace_role = ANY (private.workspace_roles_managed_by('owner'))),
  invited_by     uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  code_hash      bytea       NOT NULL UNIQUE,
  expires_at     timestamptz NOT NULL,
  accepted_at    timestamptz,
  revoked_at     timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (accepted_at IS NULL OR revoked_at IS NULL)
);

CREATE UNIQUE INDEX workspace_invitations_one_pending ON public.workspace_invitations (workspace_id, email)
  WHERE accepted_at IS NULL AND revoked_at IS NULL;
CREATE INDEX workspace_invitations_invited_by ON public.workspace_invitations (invited_by);
CREATE INDEX workspace_invitations_sent_by_workspace ON public.workspace_invitations (workspace_id, created_at);
CREATE INDEX workspace_invitations_sent_to_address ON public.workspace_invitations (email, created_at);

ALTER TABLE public.workspace_invitations ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.workspace_invitations TO service_role;

CREATE FUNCTION private.is_open(p_invitation public.workspace_invitations)
RETURNS boolean
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT p_invitation.accepted_at IS NULL AND p_invitation.revoked_at IS NULL AND p_invitation.expires_at > now()
$$;

CREATE FUNCTION private.can_be_used(p_invitation public.workspace_invitations)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT private.is_open(p_invitation)
    AND EXISTS (
      SELECT 1
      FROM public.workspaces w
      JOIN public.workspace_members inviter
        ON inviter.workspace_id = w.id
       AND inviter.user_id = p_invitation.invited_by
       AND inviter.deleted_at IS NULL
       AND p_invitation.workspace_role = ANY (private.workspace_roles_managed_by(inviter.workspace_role))
      JOIN public.profiles p ON p.id = inviter.user_id AND p.is_active AND p.deleted_at IS NULL
      WHERE w.id = p_invitation.workspace_id AND w.deleted_at IS NULL
        AND private.usable_supabase_subject(inviter.user_id) IS NOT NULL
    );
$$;

CREATE FUNCTION private.my_open_invitation(p_code text)
RETURNS public.workspace_invitations
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid        uuid := private.require_active_user();
  v_invitation public.workspace_invitations;
BEGIN
  SELECT i.* INTO v_invitation
  FROM public.workspace_invitations i
  WHERE i.code_hash = sha256(convert_to(p_code, 'UTF8'))
    AND private.can_be_used(i)
    AND private.has_other_active_owner(i.workspace_id, v_uid);

  IF v_invitation.id IS NULL THEN
    RAISE EXCEPTION 'This invitation no longer works' USING ERRCODE = 'INV01';
  END IF;

  IF private.confirmed_email(v_uid) IS DISTINCT FROM v_invitation.email THEN
    RAISE EXCEPTION 'This invitation is for another address' USING ERRCODE = 'INV02';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.workspace_members
    WHERE workspace_id = v_invitation.workspace_id
      AND user_id = v_uid
      AND deleted_at >= v_invitation.created_at
  ) THEN
    RAISE EXCEPTION 'This invitation no longer works' USING ERRCODE = 'INV01';
  END IF;

  RETURN v_invitation;
END;
$$;

CREATE FUNCTION private.close_invitations_of_former_member()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE public.workspace_invitations
  SET revoked_at = now()
  WHERE email = private.confirmed_email(NEW.user_id)
    AND workspace_id = NEW.workspace_id
    AND accepted_at IS NULL
    AND revoked_at IS NULL;
  RETURN NULL;
END;
$$;

CREATE TRIGGER close_invitations_of_former_member AFTER UPDATE OF deleted_at ON public.workspace_members
  FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) EXECUTE FUNCTION private.close_invitations_of_former_member();

CREATE FUNCTION private.assert_workspace_invitation_limits(p_workspace_id uuid, p_email text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_hourly_sends                    constant int := 20;
  c_daily_sends_to_address          constant int := 3;
  c_daily_sends_to_address_from_all constant int := 10;
  v_now     timestamptz;
  v_free_at timestamptz;
BEGIN
  SELECT created_at + interval '1 hour' INTO v_free_at
  FROM public.workspace_invitations
  WHERE workspace_id = p_workspace_id AND created_at > clock_timestamp() - interval '1 hour'
  ORDER BY created_at DESC OFFSET c_hourly_sends - 1 LIMIT 1;

  IF v_free_at IS NOT NULL THEN
    RAISE EXCEPTION 'Too many invitations' USING
      ERRCODE = 'INV04', DETAIL = ceil(extract(epoch FROM v_free_at - clock_timestamp()))::text;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('invitation:' || p_email, 0));
  v_now := clock_timestamp();

  SELECT GREATEST(
    (
      SELECT created_at
      FROM public.workspace_invitations
      WHERE email = p_email AND workspace_id = p_workspace_id AND created_at > v_now - interval '1 day'
      ORDER BY created_at DESC OFFSET c_daily_sends_to_address - 1 LIMIT 1
    ),
    (
      SELECT created_at
      FROM public.workspace_invitations
      WHERE email = p_email AND created_at > v_now - interval '1 day'
      ORDER BY created_at DESC OFFSET c_daily_sends_to_address_from_all - 1 LIMIT 1
    )
  ) + interval '1 day' INTO v_free_at;

  IF v_free_at IS NOT NULL THEN
    RAISE EXCEPTION 'Too many invitations to this address' USING
      ERRCODE = 'INV05', DETAIL = ceil(extract(epoch FROM v_free_at - v_now))::text;
  END IF;
END;
$$;

CREATE FUNCTION public.invite_to_workspace(p_workspace_id uuid, p_email text, p_workspace_role text)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_caller_id  uuid := private.require_active_user();
  v_may_give   text[] := private.workspace_roles_managed_by(private.lock_workspace_as_manager(p_workspace_id));
  v_email      text := lower(trim(p_email));
  v_code       text := encode(extensions.gen_random_bytes(32), 'hex');
  v_pending    public.workspace_invitations;
  v_invitation public.workspace_invitations;
BEGIN
  IF private.usable_supabase_subject(v_caller_id) IS NULL OR private.confirmed_email(v_caller_id) IS NULL THEN
    RAISE EXCEPTION 'Your own email must be confirmed before you invite' USING ERRCODE = '42501';
  END IF;

  IF p_workspace_role IS NULL OR p_workspace_role <> ALL (private.workspace_roles_managed_by('owner')) THEN
    RAISE EXCEPTION 'Invalid email or role' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_pending
  FROM public.workspace_invitations
  WHERE workspace_id = p_workspace_id AND email = v_email AND accepted_at IS NULL AND revoked_at IS NULL;

  IF p_workspace_role <> ALL (v_may_give)
     OR (private.is_open(v_pending) AND v_pending.workspace_role <> ALL (v_may_give)) THEN
    RAISE EXCEPTION 'Your role cannot give or replace this role' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.workspace_members m
    JOIN public.profiles p ON p.id = m.user_id AND p.deleted_at IS NULL
    WHERE m.workspace_id = p_workspace_id AND m.deleted_at IS NULL
      AND private.confirmed_email(m.user_id) = v_email
  ) THEN
    RAISE EXCEPTION 'This person is already a member' USING ERRCODE = 'INV03';
  END IF;

  PERFORM private.assert_workspace_invitation_limits(p_workspace_id, v_email);

  UPDATE public.workspace_invitations SET revoked_at = now() WHERE id = v_pending.id;

  INSERT INTO public.workspace_invitations
    (workspace_id, email, workspace_role, invited_by, code_hash, expires_at, created_at)
  VALUES
    (p_workspace_id, v_email, p_workspace_role, v_caller_id, sha256(convert_to(v_code, 'UTF8')), now() + interval '7 days', clock_timestamp())
  RETURNING * INTO v_invitation;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (
    v_caller_id,
    'workspace.invitation_created',
    'workspace',
    p_workspace_id::text,
    NULL,
    jsonb_build_object('invitation_id', v_invitation.id, 'workspace_role', p_workspace_role)
  );

  RETURN json_build_object(
    'id', v_invitation.id,
    'email', v_email,
    'code', v_code,
    'expires_at', v_invitation.expires_at,
    'workspace_name', (SELECT name FROM public.workspaces WHERE id = p_workspace_id)
  );
EXCEPTION WHEN check_violation OR not_null_violation THEN
  RAISE EXCEPTION 'Invalid email or role' USING ERRCODE = '22023';
END;
$$;
GRANT EXECUTE ON FUNCTION public.invite_to_workspace(uuid, text, text) TO authenticated;

CREATE FUNCTION public.get_workspace_invitations(p_workspace_id uuid)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_workspace_admin(p_workspace_id) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT COALESCE(
      json_agg(
        json_build_object(
          'id', i.id,
          'email', i.email,
          'workspace_role', i.workspace_role,
          'created_at', i.created_at,
          'expires_at', i.expires_at,
          'is_usable', private.can_be_used(i)
        )
        ORDER BY i.email
      ),
      '[]'::json
    )
    FROM public.workspace_invitations i
    WHERE i.workspace_id = p_workspace_id AND i.accepted_at IS NULL AND i.revoked_at IS NULL
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_workspace_invitations(uuid) TO authenticated;

CREATE FUNCTION public.revoke_workspace_invitation(p_workspace_id uuid, p_invitation_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_caller_id      uuid := private.require_active_user();
  v_caller_role    text := private.lock_workspace_as_manager(p_workspace_id);
  v_workspace_role text;
BEGIN
  SELECT workspace_role INTO v_workspace_role
  FROM public.workspace_invitations
  WHERE id = p_invitation_id
    AND workspace_id = p_workspace_id
    AND accepted_at IS NULL
    AND revoked_at IS NULL;

  IF v_workspace_role IS NULL THEN
    RAISE EXCEPTION 'Invitation not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_workspace_role <> ALL (private.workspace_roles_managed_by(v_caller_role)) THEN
    RAISE EXCEPTION 'Your role cannot revoke an invitation for this role' USING ERRCODE = '42501';
  END IF;

  UPDATE public.workspace_invitations SET revoked_at = now() WHERE id = p_invitation_id;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (
    v_caller_id,
    'workspace.invitation_revoked',
    'workspace',
    p_workspace_id::text,
    jsonb_build_object('invitation_id', p_invitation_id, 'workspace_role', v_workspace_role),
    NULL
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.revoke_workspace_invitation(uuid, uuid) TO authenticated;
