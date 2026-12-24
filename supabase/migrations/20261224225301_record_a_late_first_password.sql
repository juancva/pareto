CREATE OR REPLACE TRIGGER on_auth_user_password_changed
  AFTER UPDATE OF recovery_token ON auth.users
  FOR EACH ROW
  WHEN (
    OLD.encrypted_password IS DISTINCT FROM NEW.encrypted_password
    AND (
      OLD.encrypted_password <> ''
      OR (
        OLD.encrypted_password = ''
        AND (OLD.invited_at IS NULL OR OLD.email_confirmed_at IS NOT NULL)
      )
      OR (
        OLD.encrypted_password IS NULL
        AND OLD.invited_at IS NULL
        AND OLD.confirmation_sent_at IS NULL
      )
      OR (
        OLD.encrypted_password IS NULL
        AND OLD.email_confirmed_at < now() - interval '1 hour'
      )
    )
  )
  EXECUTE FUNCTION public.record_auth_change('password_changed');

COMMENT ON FUNCTION public.record_auth_change() IS 'Writes the audit row of a changed password, a requested email change or a changed email, without its value. Its own failure goes to the Postgres log and never blocks the change. The triggers name a column that Supabase Auth writes only in the real operation: a password change clears recovery_token, while re-encrypting the same password at sign-in does not; a request for a new email fills email_change; a person confirming a new email clears email_change in the same statement, while an admin change does not and is recorded by the admin action with its actor. The row names the person whose password changed and no actor, so a password set by an admin looks like one the person set. Clearing a password when the email is proved writes no row, and neither does the first password in the hour after it; later it does, because an open session can add one without a current password. A NULL password with a confirmation or an invitation sent tells that case apart from an account that never had one. Accepting an invite stores a random password before it confirms the email, so a first password on an unconfirmed invite writes no row either. Asking again for the address that is already pending writes no second row.';
