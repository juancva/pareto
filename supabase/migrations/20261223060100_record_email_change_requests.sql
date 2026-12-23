CREATE TRIGGER on_auth_user_email_change_requested
  AFTER UPDATE OF email_change ON auth.users
  FOR EACH ROW
  WHEN (
    COALESCE(NEW.email_change, '') <> ''
    AND OLD.email_change IS DISTINCT FROM NEW.email_change
  )
  EXECUTE FUNCTION public.record_auth_change('email_change_requested');

COMMENT ON FUNCTION public.record_auth_change() IS 'Writes the audit row of a changed password, a requested email change or a changed email, without its value. Its own failure goes to the Postgres log and never blocks the change. The triggers name a column that Supabase Auth writes only in the real operation: a password change clears recovery_token, while re-encrypting the same password at sign-in does not; a request for a new email fills email_change; a person confirming a new email clears email_change in the same statement, while an admin change does not and is recorded by the admin action with its actor.';
