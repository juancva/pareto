# Portable identity

A person is their app UUID, `profiles.id`. A login is only something that points to it: `identity_private.logins` binds the issuer and the subject of a login to that UUID. So a login can be retired or replaced without moving any data. A retired pair stays reserved, also after the account is erased, and nobody receives it again. Supabase Auth is the only login supported today.

## The issuer of a new project

Postgres accepts a session only when the `iss` of its token equals the address stored in the `supabase` row of `identity_private.issuers`. The migrations create that row empty. The first token that Supabase Auth issues to a person while `custom_access_token_hook` is on fills it, and nothing else has to be done.

- **While the hook is off**, the row stays empty: people can log in, but every private read finds nobody. Turn the hook on before the first sign-up. An operator can also fill the row by hand with `SELECT identity_private.set_supabase_issuer('<iss of a real token>');`.
- **Once filled**, the row never changes by itself. If Supabase Auth starts to issue another address, the hook refuses every token and nobody can log in. The operator then updates the `supabase` row to the new exact value, and people log in again.

## Public IDs

A User or an Organization can be written in three ways, and the app reads all of them:

- the bare UUID, `0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10`
- the type and the UUID, `user_0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10`
- the short ID stored in `public_id`, `user_7YWHMfk9JZe1LMQ5`: 16 random Base58 characters

An ID carries no permission: decode only the type you expect, and check access on every request. A short ID is case sensitive, never changes and is never issued again. Never drop `identity_private.issued_public_ids`, which guarantees it.

| Type      | Where people and callers see it                                                         |
| --------- | --------------------------------------------------------------------------------------- |
| `user_`   | Admin user search, audit actor search, the audit detail of a deleted actor              |
| `org_`    | `/portal/o/<id>` and its child routes, `organization_id` in the send-invitation request |
| `file_`   | `fileId` in the storage functions. Confirm and delete also accept the bare UUID         |
| `invite_` | The `id` that the send-invitation function returns. Accepting uses the code of the link |

Foreign keys, Realtime topics, storage paths and audit rows use the bare UUID.

- **What the app writes:** `prefixed_uuid`, unless the database operator runs `SELECT identity_private.set_public_id_output('compact');` or chooses `'uuid'`. An App Admin cannot change it, and links in the other formats keep working.
- **A row without a short ID:** a sign-up never fails because of it. The row is saved without one and `system_logs` receives an error from `trigger.set_public_id`. Fix the cause, then run `SELECT identity_private.fill_profile_public_ids();` and `SELECT identity_private.fill_organization_public_ids();` until each returns 0.
- **Search:** text that is a UUID or starts with `user_` or `org_` matches exactly as an ID and is never searched as text. An erased account keeps its UUID in the audit log and loses its short ID, so search it by UUID.

## What happens to an account

- **A session** gives access only with the registered issuer, a live Supabase session of a real login that is not banned, a binding that is not retired and an active profile. Removing any of them ends access at once. The role in the token only chooses where to go; permissions come from the database.
- **Deactivating** pauses access and ends the sessions. Reactivating also ends any session created in between.
- **Deleting a Supabase login** retires it and keeps the profile, memberships, consents and files.
- **Erasing the account** is a separate operation on the profile, followed by deleting its login. Files and activity go with it, the last owner of an organization cannot be erased, and the audit log keeps the UUID.
- **An invitation** needs its code and the confirmed address of the session. It gives only its role in that organization.
- **Realtime** can keep the permission of an open connection for a while. Notices carry only a table name, and reading the data checks permission again.

## Replace a login

No screen does this. The database operator does it, only with approved proof that both logins belong to the same person. The same email is not proof.

1. Check that the new login can be created with an address that is free and verified. If the old login holds that address, stop: never delete a login to free its email.
2. Retire the old binding and reserve the new one together. The `UPDATE` must return exactly one row; if it does not, run `ROLLBACK`.

   ```sql
   BEGIN;
   UPDATE identity_private.logins SET retired_at = now()
   WHERE issuer_key = 'supabase' AND subject = '<old-subject>'
     AND user_id = '<app-uuid>' AND retired_at IS NULL
   RETURNING user_id;
   SELECT identity_private.bind_verified_login(
     '<issuer>', '<new-subject>', '<app-uuid>', '<reference to the approved proof>'
   );
   COMMIT;
   ```

3. Create the login in Supabase Auth with that exact subject. If it fails, try again with the same subject; do not revive the old binding.
4. Check that the new session enters and the old token does not. Only then delete the old login.

The function refuses a retired subject and a binding that conflicts. The reference is an opaque id: keep the proof and the name of the operator where your team keeps approvals. `portable-identity.integration.test.ts` covers retirement and replacement.

Another provider needs code first: verification of its signed tokens, its exact issuer, its account events, and the same tests.

## Finish an email change by an admin

The screen says when the address changed but the old access could not be verified as closed, and `system_logs` has the error of `changeUserEmailAction` with `userId` and `expectedSubject`.

1. Check the address in Supabase Auth, and that `expectedSubject` is still the live binding of that UUID in `identity_private.logins`.
2. If it is, call `close_supabase_login_sessions` again with the service role, with `p_user_id` and `p_expected_subject` from that error.
3. If the binding changed, check that the old subject is retired and leave the new login alone.
