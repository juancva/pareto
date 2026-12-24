DROP FUNCTION public.close_user_sessions(uuid, uuid);

-- replaces close_user_sessions from 20261222174736_close_sessions_and_pending_links.sql
CREATE FUNCTION public.close_user_sessions(p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.assert_internal_role();
  DELETE FROM auth.identities
  WHERE user_id = p_user_id AND provider NOT IN ('email', 'phone');
  DELETE FROM auth.one_time_tokens WHERE user_id = p_user_id;
  DELETE FROM auth.sessions WHERE user_id = p_user_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.close_user_sessions(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.close_user_sessions(uuid) TO service_role;

COMMENT ON FUNCTION public.close_user_sessions(uuid) IS 'For an email changed by an admin: removes the linked providers of the user, cancels the email links not opened yet and ends every session. The person can link a provider again. An access token already issued stays valid until it expires.';
