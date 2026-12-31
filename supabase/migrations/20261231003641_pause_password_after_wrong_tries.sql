CREATE TABLE identity_private.password_tries (
  auth_user_id uuid        PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  wrong_tries  integer     NOT NULL,
  paused_until timestamptz
);
COMMENT ON TABLE identity_private.password_tries IS 'The wrong passwords of a Login since its last right one or its last new password, and the end of its Password Pause. It references auth.users and not profiles because it counts for one Login and leaves with it. No role of the API can read it: only password_verification_attempt_hook and clear_password_tries use it.';

ALTER TABLE identity_private.password_tries ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_private.password_tries FORCE ROW LEVEL SECURITY;

CREATE FUNCTION identity_private.log_password_pause_failure(p_message text, p_auth_user_id text, p_error text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.system_logs (level, source, message, context)
  VALUES ('error', 'auth.password_pause', p_message, jsonb_build_object('auth_user_id', p_auth_user_id, 'error', p_error));
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'password pause could not log a failure: %', SQLSTATE;
END;
$$;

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
    WHERE earlier.paused_until IS NULL OR earlier.paused_until <= now();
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
  PERFORM identity_private.log_password_pause_failure(
    'A password was checked without the pause', event->>'user_id', SQLSTATE || ' ' || SQLERRM
  );
  RETURN c_go_on;
END;
$$;
COMMENT ON FUNCTION public.password_verification_attempt_hook(jsonb) IS 'Supabase Auth alone may call this hook, on every login with a password of an account that has one. A wrong password goes on, because Supabase Auth itself then refuses it. A right one in a Password Pause is refused with the exact text that Supabase Auth gives to a wrong one, or the answer would say that the account exists. An error lets the login go on and is written to system_logs. A lock_timeout must not be added: it is an error, so a burst of tries would let a guess in during a pause. The timeout of Supabase Auth cancels the statement, which no function can catch, and that login fails.';
GRANT EXECUTE ON FUNCTION public.password_verification_attempt_hook(jsonb) TO supabase_auth_admin;

CREATE FUNCTION identity_private.clear_password_tries()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  DELETE FROM identity_private.password_tries WHERE auth_user_id = NEW.id;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  PERFORM identity_private.log_password_pause_failure(
    'A new password did not end the pause', NEW.id::text, SQLSTATE || ' ' || SQLERRM
  );
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION identity_private.clear_password_tries() IS 'Ends the Password Pause and the count when a password is set: by reset, account page or an admin, the first one too. The trigger names recovery_token because Supabase Auth writes it when a password changes, and not when it stores the same password with another encryption at a login.';

CREATE TRIGGER on_auth_user_password_set AFTER UPDATE OF recovery_token ON auth.users
  FOR EACH ROW WHEN (OLD.encrypted_password IS DISTINCT FROM NEW.encrypted_password)
  EXECUTE FUNCTION identity_private.clear_password_tries();
