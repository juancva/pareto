CREATE FUNCTION public.record_signup() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  INSERT INTO public.audit_logs (user_id, action, entity_type)
  SELECT NEW.id, 'signup', 'auth'
  WHERE NOT EXISTS (
    SELECT 1 FROM public.audit_logs WHERE user_id = NEW.id AND action = 'signup'
  );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'record_signup failed for user % (SQLSTATE %)', NEW.id, SQLSTATE;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.record_signup() FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.record_signup() IS 'Writes the signup audit row once per user, when the email becomes confirmed: at creation where no confirmation is asked, or later through the emailed link, an accepted invitation or an admin. Accounts confirmed before this trigger existed have no such row, unless the browser reported one. Its own failure goes to the Postgres log and never blocks the sign-up.';

CREATE TRIGGER on_auth_user_created_confirmed
  AFTER INSERT ON auth.users
  FOR EACH ROW
  WHEN (NEW.email_confirmed_at IS NOT NULL)
  EXECUTE FUNCTION public.record_signup();

CREATE TRIGGER on_auth_user_first_confirmed
  AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW
  WHEN (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL)
  EXECUTE FUNCTION public.record_signup();
