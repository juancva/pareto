CREATE OR REPLACE TRIGGER on_auth_user_password_changed
  AFTER UPDATE OF recovery_token ON auth.users
  FOR EACH ROW
  WHEN (
    OLD.encrypted_password IS DISTINCT FROM NEW.encrypted_password
    AND (
      COALESCE(OLD.encrypted_password, '') <> ''
      OR NEW.invited_at IS NULL
      OR OLD.email_confirmed_at IS NOT NULL
    )
  )
  EXECUTE FUNCTION public.record_auth_change('password_changed');

COMMENT ON FUNCTION public.record_auth_change() IS 'Writes the audit row of a changed password or email, without its value. Its own failure goes to the Postgres log and never blocks the change. Both triggers name a column that Supabase Auth writes only in the real operation: a password change clears recovery_token, while re-encrypting the same password at sign-in does not; a person confirming a new email clears email_change in the same statement, while an admin change does not and is recorded by the admin action with its actor. The row names the person whose password changed and no actor, so a password set by an admin looks like one the person set. Accepting an invite stores a random password before it confirms the email, so a first password on an unconfirmed invite writes no row.';
