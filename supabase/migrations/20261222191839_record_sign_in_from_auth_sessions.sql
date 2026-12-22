CREATE FUNCTION public.record_sign_in() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  INSERT INTO public.audit_logs (user_id, action, entity_type)
  VALUES (NEW.user_id, 'login', 'auth');

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'record_sign_in failed for user % (SQLSTATE %)', NEW.user_id, SQLSTATE;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.record_sign_in() FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.record_sign_in() IS 'Writes the login audit row for every new auth session. Its own failure goes to the Postgres log and never blocks the sign-in.';

CREATE TRIGGER on_auth_session_created
  AFTER INSERT ON auth.sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.record_sign_in();
