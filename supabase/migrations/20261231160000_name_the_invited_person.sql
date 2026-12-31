ALTER TABLE public.app_invitations
  ADD COLUMN first_name text CHECK (char_length(first_name) BETWEEN 2 AND 100),
  ADD COLUMN last_name  text CHECK (char_length(last_name) BETWEEN 2 AND 100);
COMMENT ON COLUMN public.app_invitations.first_name IS 'What the App Admin wrote, if anything. It reaches the Profile only on acceptance, and only when the Profile has no name yet.';

-- replaces invite_to_app from 20261231063821_resend_the_invitation_seen.sql
DROP FUNCTION public.invite_to_app(text, text, uuid);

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
COMMENT ON FUNCTION public.invite_to_app(text, text, uuid, text, text) IS 'Creates the invitation of an address without an account and returns the code of its link, once. It never replaces an invitation that still works, unless p_replaces names the one that the caller saw, whether that one still works or not. When another App Admin replaced it meanwhile, it refuses with INV10, or their role would be lost without anyone seeing it. A newer one of the same caller is no surprise: it is also what stays when an email did not go out. It waits for an answer or a withdrawal in progress before it looks, so it never follows an invitation that was already closed, and checks the App Admin again after that wait. The caller may see the code without harm, because accepting needs a session whose confirmed address is the invited one.';
GRANT EXECUTE ON FUNCTION public.invite_to_app(text, text, uuid, text, text) TO authenticated;

-- replaces answer_my_app_invitation from 20261230234605_invite_to_app.sql
CREATE OR REPLACE FUNCTION public.answer_my_app_invitation(p_code text, p_accept boolean)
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

-- replaces get_app_invitations from 20261231002247_follow_up_app_invitations.sql
CREATE OR REPLACE FUNCTION public.get_app_invitations(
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
    SELECT i.id, i.email, i.first_name, i.last_name, i.app_role, i.expires_at,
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
