# Portable identity

## The issuer of a new project

If Supabase Auth starts to issue another address, the hook refuses every token and nobody can log in. The operator then sets `issuer` of the `supabase` row in `identity_private.issuers` to the exact new value.

## What happens to an account

**Erasing the account** is a separate operation: delete the row in `profiles`, then its login. It is refused for the last active owner of an organization that still has other members. Memberships, activity and file rows go at once. The daily job removes the stored files and avatar later, and only when the [Vault secrets](first-deploy-checklist.md) are set.

Erasing does not remove all personal data. `audit_logs`, `user_consents` and `identity_private.logins` stay always; the organizations they created and `api_gate.write_counts` stay until you delete them. Logs and invitations expire through the `purge_*` functions.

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
     UPDATE identity_private.logins SET retired_at = now()
     WHERE issuer_key = 'supabase' AND subject = '<old-subject>'
       AND user_id = v_user_id AND retired_at IS NULL
     RETURNING user_id INTO STRICT v_user_id;

     PERFORM identity_private.bind_verified_login(
       '<issuer>', '<new-subject>', v_user_id, '<reference to the approved proof>'
     );
   END;
   $$;
   ```

3. Create the login in Supabase Auth with that exact subject. If it fails, try again with the same subject; do not revive the old binding.
4. Check that the new session enters and the old token does not. Only then delete the old login.

## Finish an email change by an admin

`system_logs` has the error of `changeUserEmailAction` with `userId` and `expectedSubject`.

1. Check the address in Supabase Auth, and that `expectedSubject` is still the live binding of that UUID in `identity_private.logins`.
2. If it is, call `close_supabase_login_sessions` again with the service role, with `p_user_id` and `p_expected_subject` from that error.
3. If the binding changed, check that the old subject is retired and leave the new login alone.
