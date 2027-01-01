# Portable identity

## The issuer of a new project

If Supabase Auth starts to issue another address, the hook refuses every token and nobody can log in. The operator then sets `issuer` of the `supabase` row in `private.issuers` to the exact new value.

## What happens to an account

**Erasing the account** is a separate operation: delete the row in `profiles`, then its login. It is refused for the last active owner of an organization that still has other members. Memberships, activity and file rows go at once. The daily job removes the stored files and avatar later, and only when the [Vault secrets](first-deploy-checklist.md) are set.

Erasing does not remove all personal data. `audit_logs`, `user_consents` and `private.logins` stay always; the organizations they created and `api_gate.write_counts` stay until you delete them. Other logs and invitations expire through `purge_expired_rows`.

Backups, Resend and PostHog keep their own copies. A law or contract that asks for more needs a migration that you design first.

## Replace a login

No screen does this. The database operator does it, only with approved proof that both logins belong to the same person. The same email is not proof.

1. Check that the new login can be created with an address that is free and verified. If the old login holds that address, stop: never delete a login to free its email.
2. Retire the old binding and reserve the new one together. When the old one is not the live binding of that person, the block fails and changes nothing.

   ```sql
   DO $$
   DECLARE
     v_user_id uuid := '<app-uuid>';
   BEGIN
     UPDATE private.logins SET retired_at = now()
     WHERE issuer_key = 'supabase' AND subject = '<old-subject>'
       AND user_id = v_user_id AND retired_at IS NULL
     RETURNING user_id INTO STRICT v_user_id;

     PERFORM private.bind_verified_login(
       '<issuer>', '<new-subject>', v_user_id, '<reference to the approved proof>'
     );
   END;
   $$;
   ```

3. Create the login in Supabase Auth with that exact subject. If it fails, try again with the same subject; do not revive the old binding.
4. Check that the new session enters and the old token does not. Only then delete the old login.

## Finish an email change by an admin

In the Audit Log, `user.email_changed_by_admin` has `old_access_removed: false`, or `user.email_change_requested_by_admin` has no second row.

1. Check the address in Supabase Auth. Find the UUID in `profiles` by the public ID of the row, and the expected subject in `private.logins`: the binding that was live at the time of the row (`linked_at` before it, `retired_at` null or after it), not the one live now.
2. If that binding is still live, call `close_supabase_login_sessions` with the service role, with `p_user_id` and `p_expected_subject`.
3. If the binding changed, check that the old subject is retired and leave the new login alone.
