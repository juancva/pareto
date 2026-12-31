# Portable identity

A person is their app UUID, `profiles.id`. A login is only something that points to it: `identity_private.logins` binds the issuer and the subject of a login to that UUID. So a login can be retired or replaced without moving any data. A retired pair stays reserved, also after the account is erased, and nobody receives it again. Supabase Auth is the only login supported today.

## The issuer of a new project

Postgres accepts a session only when the `iss` of its token equals the address stored in the `supabase` row of `identity_private.issuers`. The migrations create that row empty. The first token that Supabase Auth issues to a person while `custom_access_token_hook` is on fills it, and nothing else has to be done.

- **While the hook is off**, the row stays empty: people can log in, but every private read finds nobody. Turn the hook on before the first sign-up. An operator can also fill the row by hand with `SELECT identity_private.set_supabase_issuer('<iss of a real token>');`.
- **Once filled**, the row never changes by itself. If Supabase Auth starts to issue another address, the hook refuses every token and nobody can log in. The operator then updates the `supabase` row to the new exact value, and people log in again.

## What happens to an account

- **Deactivating** pauses access and ends the sessions. Reactivating also ends any session created in between.
- **Deleting a Supabase login** retires it and keeps the profile, memberships, consents and files.
- **Erasing the account** is a separate operation: delete the row in `profiles`, then its login. It is refused for the last active owner of an organization that still has other members. Memberships, activity and file rows go at once. The daily job removes the stored files and avatar later, and only when the [Vault secrets](first-deploy-checklist.md) are set.

Erasing does not remove all personal data. The database keeps:

| What stays                                                                                                          | For how long                        |
| ------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `audit_logs`: UUID, public ID, an IP address in some rows, and both addresses when an admin changed the email       | Always                              |
| `user_consents`: IP address and browser, no longer linked to the person                                             | Always                              |
| `identity_private.logins`: the retired login, whose subject is usually the UUID                                     | Always                              |
| Organizations they created, whose first name can contain theirs                                                     | Until you delete them               |
| `email_logs`: the address and the subject of each email                                                             | 180 days                            |
| `api_gate.write_counts`: the id of the login, usually the UUID, and when its last minute and hour of writes started | Until you delete it                 |
| `system_logs`: may name the UUID                                                                                    | 90 days                             |
| `organization_invitations`: the address that was invited                                                            | 90 days after the invitation closes |
| `app_invitations`: the address that was invited                                                                     | 90 days after it closes or expires  |

The three logs and the consents refuse a manual change or delete. A law or contract that asks for more needs a migration that you design first. Backups, Resend and PostHog keep their own copies.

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

The function refuses a retired subject and a binding that conflicts. The reference is an opaque id: keep the proof and the name of the operator where your team keeps approvals.

Another provider needs code first: verification of its signed tokens, its exact issuer, its account events, and the same tests.

## Finish an email change by an admin

The screen says when the address changed but the old access could not be verified as closed, and `system_logs` has the error of `changeUserEmailAction` with `userId` and `expectedSubject`.

1. Check the address in Supabase Auth, and that `expectedSubject` is still the live binding of that UUID in `identity_private.logins`.
2. If it is, call `close_supabase_login_sessions` again with the service role, with `p_user_id` and `p_expected_subject` from that error.
3. If the binding changed, check that the old subject is retired and leave the new login alone.
