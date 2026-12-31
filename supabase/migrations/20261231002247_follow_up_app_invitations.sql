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
      AND (v_pattern IS NULL OR public.immutable_unaccent(email) ILIKE v_pattern)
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
    SELECT i.id, i.email, i.app_role, i.expires_at,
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
COMMENT ON FUNCTION public.get_app_invitations(integer, integer, text) IS 'The pending invitations to the app, also the expired ones. is_usable leaves out whether the login of the inviter was blocked, because that table sends no notice and the list is live; can_app_invitation_be_used() checks it when the person opens or accepts.';
GRANT EXECUTE ON FUNCTION public.get_app_invitations(integer, integer, text) TO authenticated;

CREATE FUNCTION public.resend_app_invitation(p_email text, p_app_role text)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_caller_id  uuid := public.lock_app_invitations_as_admin();
  v_email      text := lower(trim(p_email));
  v_is_pending boolean;
BEGIN
  PERFORM 1 FROM public.app_invitations
  WHERE email = v_email AND accepted_at IS NULL AND revoked_at IS NULL
  FOR UPDATE;
  v_is_pending := FOUND;

  IF public.has_account(v_email) THEN
    RAISE EXCEPTION 'This address already has an account' USING ERRCODE = 'INV06';
  END IF;
  IF NOT v_is_pending THEN
    RAISE EXCEPTION 'This invitation is no longer pending' USING ERRCODE = 'INV10';
  END IF;

  RETURN public.issue_app_invitation(v_caller_id, v_email, p_app_role);
END;
$$;
COMMENT ON FUNCTION public.resend_app_invitation(text, text) IS 'Replaces the pending invitation of an address, whether it still works or not, with the role chosen now, and returns the code of the new link, once. It waits for an answer or a withdrawal in progress before it looks, so it never follows an invitation that was already closed.';
GRANT EXECUTE ON FUNCTION public.resend_app_invitation(text, text) TO authenticated;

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
COMMENT ON FUNCTION public.withdraw_app_invitation(uuid) IS 'It locks only the invitation, so it cannot deadlock with an answer or a send. The App Admin is checked again after that wait.';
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
  WHERE COALESCE(accepted_at, revoked_at, expires_at) < now() - interval '90 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
COMMENT ON FUNCTION public.purge_app_invitations() IS 'Each invitation keeps the address of someone who may have no account. The Audit Log keeps the evidence, without the address.';
GRANT EXECUTE ON FUNCTION public.purge_app_invitations() TO service_role;

SELECT cron.schedule('purge-app-invitations', '10 4 * * *', 'SELECT public.purge_app_invitations()');
