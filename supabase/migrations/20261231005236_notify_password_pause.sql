CREATE FUNCTION identity_private.request_security_notice(p_notice text, p_auth_user_id uuid)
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
    body := pg_catalog.jsonb_build_object('notice', p_notice, 'auth_user_id', p_auth_user_id),
    timeout_milliseconds := 60000
  );
END;
$$;
COMMENT ON FUNCTION identity_private.request_security_notice(text, uuid) IS 'Asks the send-security-notice function for one notice, once the transaction is saved. The request names the Login and never its address: that function decides who receives it. It raises an error when it cannot ask, so its caller catches and reports it apart from the change that it tells about.';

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

CREATE FUNCTION identity_private.report_uncounted_password(p_auth_user_id uuid, p_error text)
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
        PERFORM identity_private.request_security_notice('password_pause_failed', p_auth_user_id);
        v_context := v_context || '{"alert_requested": true}';
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_context := v_context || jsonb_build_object('alert_error', SQLSTATE || ' ' || SQLERRM);
  END;

  INSERT INTO public.system_logs (level, source, message, context)
  VALUES ('error', 'auth.password_pause', 'A password was checked without the pause', v_context);
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'password pause could not log a failure: %', SQLSTATE;
END;
$$;
COMMENT ON FUNCTION identity_private.report_uncounted_password(uuid, text) IS 'Writes a System Log row for each password that was checked without the pause, and asks for an alert at most once a minute. The row that asked says so, and only the holder of the lock looks for it, so logins that fail together ask once. The lock and the look are two statements, or the look would not see the row of the holder before.';

-- replaces password_verification_attempt_hook from 20261231003641_pause_password_after_wrong_tries.sql
CREATE OR REPLACE FUNCTION public.password_verification_attempt_hook(event jsonb)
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
  v_paused_until    timestamptz;
BEGIN
  v_auth_user_id := (event->>'user_id')::uuid;

  IF (event->>'valid')::boolean IS NOT TRUE THEN
    INSERT INTO identity_private.password_tries AS earlier (auth_user_id, wrong_tries)
    VALUES (v_auth_user_id, 1)
    ON CONFLICT (auth_user_id) DO UPDATE
    SET wrong_tries  = earlier.wrong_tries + 1,
        paused_until = CASE
          WHEN earlier.wrong_tries + 1 = c_tries_per_pause THEN now() + c_first_pause
          WHEN (earlier.wrong_tries + 1) % c_tries_per_pause = 0 THEN now() + c_next_pause
        END
    WHERE earlier.paused_until IS NULL OR earlier.paused_until <= now()
    RETURNING wrong_tries, paused_until INTO v_wrong_tries, v_paused_until;

    IF v_paused_until IS NULL THEN
      RETURN c_go_on;
    END IF;

    BEGIN
      INSERT INTO public.audit_logs (user_id, action, entity_type, after_data)
      SELECT account.user_id, 'password_paused', 'auth',
             jsonb_build_object('minutes', (extract(epoch FROM v_paused_until - now()) / 60)::integer)
      FROM identity_private.user_for_supabase_subject(v_auth_user_id) AS account(user_id)
      WHERE account.user_id IS NOT NULL;
    EXCEPTION WHEN OTHERS THEN
      PERFORM identity_private.log_password_pause_failure(
        'A Password Pause is not in the Audit Log', v_auth_user_id::text, SQLSTATE || ' ' || SQLERRM
      );
    END;

    IF v_wrong_tries = c_tries_per_pause THEN
      BEGIN
        PERFORM identity_private.request_security_notice('password_paused', v_auth_user_id);
      EXCEPTION WHEN OTHERS THEN
        PERFORM identity_private.log_password_pause_failure(
          'Nobody was told about a Password Pause', v_auth_user_id::text, SQLSTATE || ' ' || SQLERRM
        );
      END;
    END IF;
    RETURN c_go_on;
  END IF;

  SELECT paused_until INTO v_paused_until
  FROM identity_private.password_tries
  WHERE auth_user_id = v_auth_user_id
  FOR UPDATE;

  IF v_paused_until > now() THEN
    RETURN c_refuse;
  END IF;

  DELETE FROM identity_private.password_tries WHERE auth_user_id = v_auth_user_id;
  RETURN c_go_on;
EXCEPTION WHEN OTHERS THEN
  PERFORM identity_private.report_uncounted_password(v_auth_user_id, SQLSTATE || ' ' || SQLERRM);
  RETURN c_go_on;
END;
$$;
COMMENT ON FUNCTION public.password_verification_attempt_hook(jsonb) IS 'Supabase Auth alone may call this hook, on every login with a password of an account that has one. A wrong password goes on, because Supabase Auth itself then refuses it. A right one in a Password Pause is refused with the exact text that Supabase Auth gives to a wrong one, or the answer would say that the account exists. Each pause leaves an Audit Log row and the first one of a count asks for a notice; an error in either is logged and the pause stays. An error in the count lets the login go on, is logged and alerts. A lock_timeout must not be added: it is an error, so a burst of tries would let a guess in during a pause. The timeout of Supabase Auth cancels the statement, which no function can catch, and that login fails.';
