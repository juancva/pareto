DROP FUNCTION public.close_user_sessions(uuid);

-- replaces close_user_sessions from 20261222173738_close_sessions_after_admin_email_change.sql
CREATE FUNCTION public.close_user_sessions(p_user_id uuid, p_kept_session_id uuid DEFAULT NULL)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.assert_internal_role();
  DELETE FROM auth.one_time_tokens WHERE user_id = p_user_id;
  DELETE FROM auth.sessions
  WHERE user_id = p_user_id AND id IS DISTINCT FROM p_kept_session_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.close_user_sessions(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.close_user_sessions(uuid, uuid) TO service_role;

COMMENT ON FUNCTION public.close_user_sessions(uuid, uuid) IS 'Cancels the email links a user has not opened and ends every session except the one to keep. An access token already issued stays valid until it expires.';
