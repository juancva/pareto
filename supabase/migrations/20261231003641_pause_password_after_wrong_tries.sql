CREATE TABLE identity_private.password_tries (
  auth_user_id  uuid        PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  wrong_tries   integer     NOT NULL,
  pause_ends_at timestamptz
);
COMMENT ON TABLE identity_private.password_tries IS 'The wrong passwords of a Login since its last right one or its last new password, and the end of its Password Pause. It references auth.users and not profiles because it counts for one Login and leaves with it. No role of the API can read it: only password_verification_attempt_hook and clear_password_tries use it.';

ALTER TABLE identity_private.password_tries ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_private.password_tries FORCE ROW LEVEL SECURITY;

CREATE FUNCTION identity_private.call_send_security_notice(p_body jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_project_url text;
  v_key         text;
BEGIN
  SELECT decrypted_secret INTO v_project_url
    FROM vault.decrypted_secrets WHERE name = 'project_url';
  SELECT decrypted_secret INTO v_key
    FROM vault.decrypted_secrets WHERE name = 'secret_key';

  IF v_project_url IS NULL OR v_key IS NULL THEN
    RAISE EXCEPTION 'the Vault secrets project_url and secret_key are missing';
  END IF;

  PERFORM net.http_post(
    url := v_project_url || '/functions/v1/send-security-notice',
    headers := pg_catalog.jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_key
    ),
    body := p_body,
    timeout_milliseconds := 60000
  );
END;
$$;
COMMENT ON FUNCTION identity_private.call_send_security_notice(jsonb) IS 'Calls the send-security-notice function once the transaction is saved. The body has the auth_user_id of a Login, never its address, and one of two requests: notice, the name of a Security Notice for the owner of that Login, or alert, the name of a failure that an operator must hear about and that sends no email. It raises an error when it cannot ask, so its caller catches and reports it apart from the change that it tells about.';

CREATE FUNCTION public.get_security_notice_recipient(p_auth_user_id uuid)
RETURNS TABLE(user_id uuid, email text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role();

  RETURN QUERY
  SELECT p.id, u.email::text
  FROM auth.users u
  JOIN public.profiles p ON p.id = identity_private.user_for_supabase_subject(u.id)
  WHERE u.id = p_auth_user_id
    AND u.id = identity_private.usable_supabase_subject(p.id)
    AND u.email <> ''
    AND u.email_confirmed_at IS NOT NULL
    AND p.is_active
    AND p.deleted_at IS NULL;
END;
$$;
COMMENT ON FUNCTION public.get_security_notice_recipient(uuid) IS 'Who hears about the security of a Login: its confirmed address, only while the Login exists and its User is active. No row means nobody.';
GRANT EXECUTE ON FUNCTION public.get_security_notice_recipient(uuid) TO service_role;

CREATE FUNCTION identity_private.report_password_pause_failure(p_message text, p_auth_user_id uuid, p_error text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_context jsonb := jsonb_build_object('auth_user_id', p_auth_user_id, 'error', p_error);
BEGIN
  BEGIN
    IF pg_try_advisory_xact_lock(hashtextextended('password_pause_alert', 0)) THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.system_logs
        WHERE created_at > now() - interval '1 minute'
          AND source = 'auth.password_pause'
          AND context ? 'alert_requested'
      ) THEN
        PERFORM identity_private.call_send_security_notice(
          jsonb_build_object('alert', 'password_pause_failed', 'auth_user_id', p_auth_user_id)
        );
        v_context := v_context || '{"alert_requested": true}';
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_context := v_context || jsonb_build_object('alert_error', SQLSTATE || ' ' || SQLERRM);
  END;

  BEGIN
    PERFORM public.log_event('error', 'auth.password_pause', p_message, v_context);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'password pause could not log a failure: %', SQLSTATE;
  END;
END;
$$;
COMMENT ON FUNCTION identity_private.report_password_pause_failure(text, uuid, text) IS 'The only reporter of the Password Pause: the count, its Audit Log row, its notice and its end by a new password. It writes a System Log row for each failure and asks for an alert at most once a minute. The row that asked says so, and only the holder of the lock looks for it, so failures that arrive together ask once. The lock and the look are two statements, or the look would not see the row of the holder before. The alert and the row have a block each, so a System Log that fails does not cancel the alert.';

CREATE FUNCTION public.password_verification_attempt_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_tries_per_pause constant integer  := 10;
  c_first_pause     constant interval := interval '15 minutes';
  c_next_pause      constant interval := interval '1 hour';
  c_go_on           constant jsonb    := '{"decision": "continue"}';
  c_refuse          constant jsonb    := '{"decision": "reject", "message": "Invalid login credentials", "should_logout_user": false}';
  v_auth_user_id    uuid;
  v_wrong_tries     integer;
  v_pause_ends_at   timestamptz;
BEGIN
  v_auth_user_id := (event->>'user_id')::uuid;

  IF (event->>'valid')::boolean IS NOT TRUE THEN
    INSERT INTO identity_private.password_tries AS earlier (auth_user_id, wrong_tries)
    VALUES (v_auth_user_id, 1)
    ON CONFLICT (auth_user_id) DO UPDATE
    SET wrong_tries   = earlier.wrong_tries + 1,
        pause_ends_at = CASE
          WHEN earlier.wrong_tries + 1 = c_tries_per_pause THEN now() + c_first_pause
          WHEN (earlier.wrong_tries + 1) % c_tries_per_pause = 0 THEN now() + c_next_pause
        END
    WHERE earlier.pause_ends_at IS NULL OR earlier.pause_ends_at <= now()
    RETURNING wrong_tries, pause_ends_at INTO v_wrong_tries, v_pause_ends_at;

    IF v_pause_ends_at IS NULL THEN
      RETURN c_go_on;
    END IF;

    BEGIN
      INSERT INTO public.audit_logs (user_id, action, entity_type, after_data)
      SELECT account.user_id, 'password_paused', 'auth',
             jsonb_build_object('minutes', (extract(epoch FROM v_pause_ends_at - now()) / 60)::integer)
      FROM identity_private.user_for_supabase_subject(v_auth_user_id) AS account(user_id)
      WHERE account.user_id IS NOT NULL;
    EXCEPTION WHEN OTHERS THEN
      PERFORM identity_private.report_password_pause_failure(
        'A Password Pause is not in the Audit Log', v_auth_user_id, SQLSTATE || ' ' || SQLERRM
      );
    END;

    IF v_wrong_tries = c_tries_per_pause THEN
      BEGIN
        PERFORM identity_private.call_send_security_notice(
          jsonb_build_object('notice', 'password_paused', 'auth_user_id', v_auth_user_id)
        );
      EXCEPTION WHEN OTHERS THEN
        PERFORM identity_private.report_password_pause_failure(
          'Nobody was told about a Password Pause', v_auth_user_id, SQLSTATE || ' ' || SQLERRM
        );
      END;
    END IF;
    RETURN c_go_on;
  END IF;

  SELECT pause_ends_at INTO v_pause_ends_at
  FROM identity_private.password_tries
  WHERE auth_user_id = v_auth_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN c_go_on;
  END IF;

  IF v_pause_ends_at > now() THEN
    RETURN c_refuse;
  END IF;

  DELETE FROM identity_private.password_tries WHERE auth_user_id = v_auth_user_id;
  RETURN c_go_on;
EXCEPTION WHEN OTHERS THEN
  PERFORM identity_private.report_password_pause_failure(
    'A password was checked without the pause', v_auth_user_id, SQLSTATE || ' ' || SQLERRM
  );
  RETURN c_go_on;
END;
$$;
COMMENT ON FUNCTION public.password_verification_attempt_hook(jsonb) IS 'Supabase Auth alone may call this hook, on every login with a password of an account that has one. A wrong password goes on, because Supabase Auth itself then refuses it. A right one in a Password Pause is refused with the exact text that Supabase Auth gives to a wrong one, or the answer would say that the account exists. A right one that finds no row deletes nothing, or it would erase a wrong try that arrived in between. Each pause leaves an Audit Log row and the first one of a count asks for a notice; an error in either is reported and the pause stays. An error in the count lets the login go on and is reported. A lock_timeout must not be added: it is an error, so a burst of tries would let a guess in during a pause. The timeout of Supabase Auth cancels the statement, which no function can catch, and that login fails.';
GRANT EXECUTE ON FUNCTION public.password_verification_attempt_hook(jsonb) TO supabase_auth_admin;

CREATE FUNCTION identity_private.clear_password_tries()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  DELETE FROM identity_private.password_tries WHERE auth_user_id = NEW.id;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  PERFORM identity_private.report_password_pause_failure(
    'A new password did not end the pause', NEW.id, SQLSTATE || ' ' || SQLERRM
  );
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION identity_private.clear_password_tries() IS 'Ends the Password Pause and the count when a password is set: by reset, account page or an admin, the first one too. The trigger names recovery_token because Supabase Auth writes it when a password changes, and not when it stores the same password with another encryption at a login.';

CREATE TRIGGER on_auth_user_password_set AFTER UPDATE OF recovery_token ON auth.users
  FOR EACH ROW WHEN (OLD.encrypted_password IS DISTINCT FROM NEW.encrypted_password)
  EXECUTE FUNCTION identity_private.clear_password_tries();
