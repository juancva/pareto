CREATE TABLE public.app_invitations (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email       text        NOT NULL CHECK (
                            email = lower(trim(email))
                            AND length(email) <= 254
                            AND email ~ '^[^@[:space:]<>,;"]+@[^@[:space:]<>,;"]+\.[^@[:space:]<>,;"]+$'
                          ),
  app_role    text        NOT NULL CHECK (app_role = ANY (public.app_roles())),
  invited_by  uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  code_hash   bytea       NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  accepted_at timestamptz,
  revoked_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (accepted_at IS NULL OR revoked_at IS NULL)
);

CREATE UNIQUE INDEX app_invitations_one_pending ON public.app_invitations (email)
  WHERE accepted_at IS NULL AND revoked_at IS NULL;
CREATE INDEX app_invitations_invited_by ON public.app_invitations (invited_by);
CREATE INDEX app_invitations_sent ON public.app_invitations (created_at);
CREATE INDEX app_invitations_sent_to_address ON public.app_invitations (email, created_at);

ALTER TABLE public.app_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_invitations FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_invitations TO service_role;

CREATE FUNCTION public.is_app_invitation_open(p_invitation public.app_invitations)
RETURNS boolean
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT p_invitation.accepted_at IS NULL AND p_invitation.revoked_at IS NULL AND p_invitation.expires_at > now()
$$;

CREATE FUNCTION public.can_app_invitation_be_used(p_invitation public.app_invitations)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.is_app_invitation_open(p_invitation)
    AND public.is_active_admin(p_invitation.invited_by)
    AND identity_private.usable_supabase_subject(p_invitation.invited_by) IS NOT NULL
$$;

CREATE FUNCTION public.is_app_invitation(p_code text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.app_invitations WHERE code_hash = sha256(convert_to(p_code, 'UTF8')))
$$;

CREATE FUNCTION public.my_open_app_invitation(p_code text)
RETURNS public.app_invitations
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid        uuid := public.require_active_user();
  v_invitation public.app_invitations;
BEGIN
  SELECT i.* INTO v_invitation
  FROM public.app_invitations i
  WHERE i.code_hash = sha256(convert_to(p_code, 'UTF8')) AND public.can_app_invitation_be_used(i);

  IF v_invitation.id IS NULL THEN
    RAISE EXCEPTION 'This invitation no longer works' USING ERRCODE = 'INV01';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = identity_private.supabase_subject(v_uid) AND email_confirmed_at IS NOT NULL AND lower(email) = v_invitation.email
  ) THEN
    RAISE EXCEPTION 'This invitation is for another address' USING ERRCODE = 'INV02';
  END IF;

  RETURN v_invitation;
END;
$$;

CREATE FUNCTION public.has_account(p_email text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.users
    WHERE lower(email) = p_email AND email_confirmed_at IS NOT NULL AND deleted_at IS NULL
  ) OR EXISTS (
    SELECT 1
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = identity_private.supabase_subject(p.id)
    WHERE lower(p.email) = p_email AND p.deleted_at IS NULL
      AND (u.id IS NULL OR u.email_confirmed_at IS NOT NULL)
  )
$$;

CREATE FUNCTION public.lock_app_invitations_as_admin()
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid;
BEGIN
  PERFORM public.require_admin();
  PERFORM pg_advisory_xact_lock(hashtextextended('app_invitations', 0));
  v_caller_id := public.require_admin();

  IF NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = identity_private.usable_supabase_subject(v_caller_id) AND email_confirmed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Your own email must be confirmed before you invite' USING ERRCODE = '42501';
  END IF;

  RETURN v_caller_id;
END;
$$;

CREATE FUNCTION public.assert_app_invitation_limits(p_email text)
RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_daily_sends            constant int := 500;
  c_daily_sends_to_address constant int := 10;
  v_now                    timestamptz := clock_timestamp();
  v_app_free_at            timestamptz;
  v_address_free_at        timestamptz;
BEGIN
  SELECT created_at + interval '1 day' INTO v_app_free_at
  FROM public.app_invitations
  WHERE created_at > v_now - interval '1 day'
  ORDER BY created_at DESC OFFSET c_daily_sends - 1 LIMIT 1;

  SELECT GREATEST(
    (
      SELECT created_at + interval '1 day'
      FROM public.app_invitations
      WHERE email = p_email AND created_at > v_now - interval '1 day'
      ORDER BY created_at DESC OFFSET c_daily_sends_to_address - 1 LIMIT 1
    ),
    (
      SELECT max(created_at) + interval '1 minute'
      FROM public.app_invitations
      WHERE email = p_email AND created_at > v_now - interval '1 minute'
    )
  ) INTO v_address_free_at;

  IF GREATEST(v_app_free_at, v_address_free_at) IS NOT NULL THEN
    RAISE EXCEPTION 'Too many invitations' USING
      ERRCODE = CASE WHEN v_address_free_at >= COALESCE(v_app_free_at, v_address_free_at) THEN 'INV09' ELSE 'INV08' END,
      DETAIL = ceil(extract(epoch FROM GREATEST(v_app_free_at, v_address_free_at) - v_now))::text;
  END IF;
END;
$$;

CREATE FUNCTION public.invite_to_app(p_email text, p_app_role text, p_send_again boolean DEFAULT false)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_caller_id  uuid := public.lock_app_invitations_as_admin();
  v_email      text := lower(trim(p_email));
  v_code       text := encode(extensions.gen_random_bytes(32), 'hex');
  v_pending    public.app_invitations;
  v_invitation public.app_invitations;
BEGIN
  SELECT * INTO v_pending
  FROM public.app_invitations
  WHERE email = v_email AND accepted_at IS NULL AND revoked_at IS NULL
  FOR UPDATE;
  PERFORM public.require_admin();

  IF public.has_account(v_email) THEN
    RAISE EXCEPTION 'This address already has an account' USING ERRCODE = 'INV06';
  END IF;

  IF p_send_again THEN
    IF v_pending.id IS NULL THEN
      RAISE EXCEPTION 'This invitation is no longer pending' USING ERRCODE = 'INV10';
    END IF;
  ELSIF public.can_app_invitation_be_used(v_pending) THEN
    RAISE EXCEPTION 'This address already has an invitation' USING ERRCODE = 'INV07';
  END IF;

  PERFORM public.assert_app_invitation_limits(v_email);

  UPDATE public.app_invitations SET revoked_at = now() WHERE id = v_pending.id;

  INSERT INTO public.app_invitations (email, app_role, invited_by, code_hash, expires_at, created_at)
  VALUES (v_email, p_app_role, v_caller_id, sha256(convert_to(v_code, 'UTF8')), now() + interval '7 days', clock_timestamp())
  RETURNING * INTO v_invitation;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, after_data)
  VALUES (v_caller_id, 'app_invitation.created', 'app_invitation', v_invitation.id::text, jsonb_build_object('app_role', p_app_role));

  RETURN json_build_object(
    'id', v_invitation.id,
    'email', v_invitation.email,
    'code', v_code,
    'expires_at', v_invitation.expires_at
  );
EXCEPTION WHEN check_violation OR not_null_violation THEN
  RAISE EXCEPTION 'Invalid email or role' USING ERRCODE = '22023';
END;
$$;
GRANT EXECUTE ON FUNCTION public.invite_to_app(text, text, boolean) TO authenticated;

CREATE FUNCTION public.answer_my_app_invitation(p_code text, p_accept boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid        uuid := public.require_active_user();
  v_invitation public.app_invitations := public.my_open_app_invitation(p_code);
  v_app_role   text;
BEGIN
  SELECT app_role INTO v_app_role FROM public.profiles WHERE id = v_uid FOR UPDATE;
  PERFORM 1 FROM public.app_invitations WHERE id = v_invitation.id FOR UPDATE;
  v_invitation := public.my_open_app_invitation(p_code);

  IF EXISTS (
    SELECT 1
    FROM public.audit_logs l
    JOIN public.profiles p ON p.id = v_uid AND l.entity_id = p.public_id
    WHERE l.entity_type = 'user' AND l.action = 'user.role_changed' AND l.created_at > v_invitation.created_at
  ) THEN
    RAISE EXCEPTION 'This invitation no longer works' USING ERRCODE = 'INV01';
  END IF;

  UPDATE public.app_invitations
  SET accepted_at = CASE WHEN p_accept THEN now() END,
      revoked_at  = CASE WHEN p_accept THEN NULL ELSE now() END
  WHERE id = v_invitation.id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, after_data)
  VALUES (
    v_uid,
    CASE WHEN p_accept THEN 'app_invitation.accepted' ELSE 'app_invitation.declined' END,
    'app_invitation',
    v_invitation.id::text,
    jsonb_build_object('app_role', v_invitation.app_role)
  );

  IF p_accept AND v_app_role = 'standard' THEN
    PERFORM identity_private.change_app_role(v_uid, v_uid, v_invitation.app_role, v_invitation.id);
  END IF;
END;
$$;

-- replaces get_my_invitation from 20260101000300_invitations.sql
CREATE OR REPLACE FUNCTION public.get_my_invitation(p_code text)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF public.is_app_invitation(p_code) THEN
    RETURN (
      SELECT json_build_object('app_role', i.app_role, 'invited_by', p.email)
      FROM public.my_open_app_invitation(p_code) i
      JOIN public.profiles p ON p.id = i.invited_by
    );
  END IF;

  RETURN (
    SELECT json_build_object(
      'organization_name', o.name,
      'org_role', i.org_role,
      'invited_by', p.email
    )
    FROM public.my_open_invitation(p_code) i
    JOIN public.organizations o ON o.id = i.organization_id
    JOIN public.profiles p ON p.id = i.invited_by
  );
END;
$$;

-- replaces answer_my_invitation from 20260101000300_invitations.sql
CREATE OR REPLACE FUNCTION public.answer_my_invitation(p_code text, p_accept boolean)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid        uuid := public.require_active_user();
  v_invitation public.organization_invitations;
  v_joined     boolean := false;
BEGIN
  IF p_accept IS NULL THEN
    RAISE EXCEPTION 'Accept or decline' USING ERRCODE = '22023';
  END IF;

  IF public.is_app_invitation(p_code) THEN
    PERFORM public.answer_my_app_invitation(p_code, p_accept);
    RETURN NULL;
  END IF;

  v_invitation := public.my_open_invitation(p_code);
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

CREATE FUNCTION public.who_hears_about_app_invitations(p_changed public.app_invitations[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH changed AS (
    SELECT email FROM unnest(p_changed) WHERE accepted_at IS NULL AND revoked_at IS NULL
  )
  SELECT admin_id, false FROM public.active_admin_ids() admin_id WHERE EXISTS (SELECT 1 FROM changed)
  UNION
  SELECT invited.id, false
  FROM changed
  JOIN public.profiles invited ON invited.email = changed.email AND invited.is_active AND invited.deleted_at IS NULL;
$$;

CREATE TRIGGER announce_insert AFTER INSERT ON public.app_invitations
  REFERENCING NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_update AFTER UPDATE ON public.app_invitations
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();
CREATE TRIGGER announce_delete AFTER DELETE ON public.app_invitations
  REFERENCING OLD TABLE AS before_change FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();

-- replaces who_hears_about_profiles from 20260101001000_realtime.sql
CREATE OR REPLACE FUNCTION public.who_hears_about_profiles(p_changed public.profiles[])
RETURNS TABLE(person_id uuid, is_public boolean)
LANGUAGE sql STABLE SET search_path = ''
AS $$
  SELECT changed.id, false FROM unnest(p_changed) changed
  UNION
  SELECT person.id, false
  FROM (
    SELECT id FROM public.active_admin_ids() id
    UNION
    SELECT colleague.user_id
    FROM unnest(p_changed) changed
    JOIN public.organization_members mine ON mine.user_id = changed.id AND mine.deleted_at IS NULL
    JOIN public.organizations o ON o.id = mine.organization_id AND o.deleted_at IS NULL
    JOIN public.organization_members colleague ON colleague.organization_id = o.id AND colleague.deleted_at IS NULL
    UNION
    SELECT invited.id
    FROM unnest(p_changed) changed
    JOIN public.organization_invitations i ON i.invited_by = changed.id
    JOIN public.profiles invited ON invited.email = i.email
    WHERE public.is_open(i)
    UNION
    SELECT invited.id
    FROM unnest(p_changed) changed
    JOIN public.organization_members owner
      ON owner.user_id = changed.id AND owner.org_role = 'owner' AND owner.deleted_at IS NULL
    JOIN public.organization_invitations i ON i.organization_id = owner.organization_id
    JOIN public.profiles invited ON invited.email = i.email
    WHERE public.is_open(i)
    UNION
    SELECT invited.id
    FROM unnest(p_changed) changed
    JOIN public.app_invitations i ON i.invited_by = changed.id
    JOIN public.profiles invited ON invited.email = i.email
    WHERE public.is_app_invitation_open(i)
  ) recipient
  JOIN public.profiles person ON person.id = recipient.id AND person.is_active AND person.deleted_at IS NULL;
$$;
