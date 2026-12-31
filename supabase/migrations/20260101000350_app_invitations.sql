CREATE TABLE public.app_invitations (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email       text        NOT NULL CHECK (
                            email = lower(trim(email))
                            AND length(email) <= 254
                            AND email ~ '^[^@[:space:]<>,;"]+@[^@[:space:]<>,;"]+\.[^@[:space:]<>,;"]+$'
                          ),
  first_name  text        CHECK (char_length(first_name) BETWEEN 2 AND 100),
  last_name   text        CHECK (char_length(last_name) BETWEEN 2 AND 100),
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

CREATE FUNCTION public.invite_to_app(
  p_email text,
  p_app_role text,
  p_replaces uuid DEFAULT NULL,
  p_first_name text DEFAULT NULL,
  p_last_name text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_caller_id  uuid := public.lock_app_invitations_as_admin();
  v_email      text := lower(trim(p_email));
  v_first_name text := NULLIF(trim(p_first_name), '');
  v_last_name  text := NULLIF(trim(p_last_name), '');
  v_code       text := encode(extensions.gen_random_bytes(32), 'hex');
  v_pending    public.app_invitations;
  v_invitation public.app_invitations;
BEGIN
  PERFORM public.assert_profile_fields(NULL, v_first_name, v_last_name, NULL);

  SELECT * INTO v_pending
  FROM public.app_invitations
  WHERE email = v_email AND accepted_at IS NULL AND revoked_at IS NULL
  FOR UPDATE;
  PERFORM public.require_admin();

  IF public.has_account(v_email) THEN
    RAISE EXCEPTION 'This address already has an account' USING ERRCODE = 'INV06';
  END IF;

  IF p_replaces IS NOT NULL THEN
    IF v_pending.id IS NULL
       OR (v_pending.id <> p_replaces AND v_pending.invited_by IS DISTINCT FROM v_caller_id) THEN
      RAISE EXCEPTION 'This invitation is no longer pending' USING ERRCODE = 'INV10';
    END IF;
  ELSIF public.can_app_invitation_be_used(v_pending) THEN
    RAISE EXCEPTION 'This address already has an invitation' USING ERRCODE = 'INV07';
  END IF;

  PERFORM public.assert_app_invitation_limits(v_email);

  UPDATE public.app_invitations SET revoked_at = now() WHERE id = v_pending.id;

  INSERT INTO public.app_invitations (email, first_name, last_name, app_role, invited_by, code_hash, expires_at, created_at)
  VALUES (v_email, v_first_name, v_last_name, p_app_role, v_caller_id, sha256(convert_to(v_code, 'UTF8')), now() + interval '7 days', clock_timestamp())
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
GRANT EXECUTE ON FUNCTION public.invite_to_app(text, text, uuid, text, text) TO authenticated;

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

  IF p_accept THEN
    UPDATE public.profiles
    SET first_name = v_invitation.first_name, last_name = v_invitation.last_name, updated_by = v_uid
    WHERE id = v_uid AND first_name IS NULL AND last_name IS NULL
      AND COALESCE(v_invitation.first_name, v_invitation.last_name) IS NOT NULL;
  END IF;

  IF p_accept AND v_app_role = 'standard' THEN
    PERFORM identity_private.change_app_role(v_uid, v_uid, v_invitation.app_role, v_invitation.id);
  END IF;
END;
$$;

CREATE FUNCTION public.get_app_invitations(
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 20,
  p_search text DEFAULT ''
)
RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_pattern text := public.search_pattern(p_search);
  v_address text := lower(trim(p_search));
BEGIN
  PERFORM public.require_admin();

  RETURN (WITH matching AS (
    SELECT id, email
    FROM public.app_invitations
    WHERE accepted_at IS NULL AND revoked_at IS NULL
      AND (v_pattern IS NULL OR public.person_search_text(first_name, last_name, email) ILIKE v_pattern)
  ),
  offset_page AS (
    SELECT * FROM public.offset_page((SELECT count(*) FROM matching), p_page, p_page_size)
  ),
  page_ids AS (
    SELECT id
    FROM matching
    ORDER BY email = v_address DESC, email
    LIMIT (SELECT page_size FROM offset_page)
    OFFSET (SELECT row_offset FROM offset_page)
  ),
  page_rows AS (
    SELECT i.id, i.email, i.first_name, i.last_name, i.app_role, i.created_at, i.expires_at,
      public.is_app_invitation_open(i) AND public.is_active_admin(i.invited_by) AS is_usable
    FROM page_ids
    JOIN public.app_invitations i ON i.id = page_ids.id
  )
  SELECT reply || jsonb_build_object(
    'data', (SELECT COALESCE(jsonb_agg(to_jsonb(page_rows) ORDER BY page_rows.email = v_address DESC, page_rows.email), '[]'::jsonb) FROM page_rows)
  )
  FROM offset_page);
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_app_invitations(integer, integer, text) TO authenticated;

CREATE FUNCTION public.withdraw_app_invitation(p_invitation_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := public.require_admin();
  v_app_role  text;
BEGIN
  UPDATE public.app_invitations SET revoked_at = now()
  WHERE id = p_invitation_id AND accepted_at IS NULL AND revoked_at IS NULL
  RETURNING app_role INTO v_app_role;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This invitation is no longer pending' USING ERRCODE = 'INV10';
  END IF;

  v_caller_id := public.require_admin();

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data)
  VALUES (v_caller_id, 'app_invitation.withdrawn', 'app_invitation', p_invitation_id::text, jsonb_build_object('app_role', v_app_role));
END;
$$;
GRANT EXECUTE ON FUNCTION public.withdraw_app_invitation(uuid) TO authenticated;

CREATE FUNCTION public.purge_app_invitations()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  DELETE FROM public.app_invitations
  WHERE LEAST(accepted_at, revoked_at, expires_at) < now() - interval '90 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
GRANT EXECUTE ON FUNCTION public.purge_app_invitations() TO service_role;

CREATE FUNCTION public.get_my_invitation(p_code text)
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
GRANT EXECUTE ON FUNCTION public.get_my_invitation(text) TO authenticated;

CREATE FUNCTION public.answer_my_invitation(p_code text, p_accept boolean)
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
GRANT EXECUTE ON FUNCTION public.answer_my_invitation(text, boolean) TO authenticated;
