-- replaces close_user_sessions from 20261224151000_remove_linked_providers_after_admin_email_change.sql
CREATE OR REPLACE FUNCTION public.close_user_sessions(p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.assert_internal_role();
  UPDATE auth.users SET encrypted_password = '' WHERE id = p_user_id;
  UPDATE auth.users
  SET confirmation_token = '',
      recovery_token = '',
      email_change = '',
      email_change_token_current = '',
      email_change_token_new = '',
      email_change_confirm_status = 0,
      phone_change_token = '',
      reauthentication_token = ''
  WHERE id = p_user_id;
  DELETE FROM auth.identities
  WHERE user_id = p_user_id AND provider NOT IN ('email', 'phone');
  DELETE FROM auth.one_time_tokens WHERE user_id = p_user_id;
  DELETE FROM auth.sessions WHERE user_id = p_user_id;
END;
$function$;

COMMENT ON FUNCTION public.close_user_sessions(uuid) IS 'For an email changed by an admin: removes the password and the linked providers of the user, cancels the email links, codes and email change not finished yet and ends every session, so only the new address opens the account. The person sets a password from the forgot password page and can link a provider again. The password is cleared in its own statement because on_auth_user_password_changed watches recovery_token and would record a change made by the person, and it is left empty, not NULL, so that trigger records the next one. An access token already issued stays valid until it expires.';
