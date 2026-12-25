CREATE FUNCTION public.record_auth_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  INSERT INTO public.audit_logs (user_id, action, entity_type)
  VALUES (NEW.id, TG_ARGV[0], 'auth');

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'record_auth_change failed for user % (SQLSTATE %)', NEW.id, SQLSTATE;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.record_auth_change() FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.record_auth_change() IS 'Writes the audit row of a changed password or email, without its value. Its own failure goes to the Postgres log and never blocks the change. Both triggers name a column that Supabase Auth writes only in the real operation: a password change clears recovery_token, while re-encrypting the same password at sign-in does not; a person confirming a new email clears email_change in the same statement, while an admin change does not and is recorded by the admin action with its actor.';

CREATE TRIGGER on_auth_user_password_changed
  AFTER UPDATE OF recovery_token ON auth.users
  FOR EACH ROW
  WHEN (
    OLD.encrypted_password IS DISTINCT FROM NEW.encrypted_password
    AND (COALESCE(OLD.encrypted_password, '') <> '' OR NEW.invited_at IS NULL)
  )
  EXECUTE FUNCTION public.record_auth_change('password_changed');

CREATE TRIGGER on_auth_user_email_confirmed
  AFTER UPDATE OF email_change ON auth.users
  FOR EACH ROW
  WHEN (OLD.email IS DISTINCT FROM NEW.email)
  EXECUTE FUNCTION public.record_auth_change('email_changed');
