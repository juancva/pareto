CREATE FUNCTION public.close_user_sessions(p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.assert_internal_role();
  DELETE FROM auth.sessions WHERE user_id = p_user_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.close_user_sessions(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.close_user_sessions(uuid) TO service_role;

COMMENT ON FUNCTION public.close_user_sessions(uuid) IS 'Ends every session of a user. An access token already issued stays valid until it expires.';
