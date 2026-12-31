-- replaces password_verification_attempt_hook from 20261231003641_pause_password_after_wrong_tries.sql
CREATE OR REPLACE FUNCTION public.password_verification_attempt_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_tries_per_pause constant integer  := 10;
  c_pause           constant interval := interval '1 hour';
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
          WHEN (earlier.wrong_tries + 1) % c_tries_per_pause = 0 THEN now() + c_pause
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
        PERFORM identity_private.call_edge_function(
          'send-security-notice',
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
