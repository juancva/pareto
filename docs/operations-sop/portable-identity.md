# Portable app identity

`profiles.id` is Pareto's permanent User UUID. The existing value becomes the app UUID during backfill. App data points to this UUID. `identity_private.logins` binds a provider issuer and subject to it. The database reserves retired pairs, including after hard account deletion. Keep this binding in every fork, including Supabase-only deployments, so retiring a login never requires rewriting ownership. Supabase Auth is the default and only supported issuer. A WorkOS integration requires the checks below before it can become a setup option.

## Public ID contract

A User or an Organization can be written in three ways, and all three are read everywhere:

- its bare PostgreSQL UUID, `0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10`
- the type prefix and the UUID, `user_0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10`
- its short ID, `user_7YWHMfk9JZe1LMQ5`: the type prefix and 16 random characters of the Bitcoin Base58 alphabet, stored in `public_id` (ADR-0149)

A short ID is exact: case matters, it never changes and nobody receives it again, even after the account is erased. The same UUID can appear in different types. Decode only the expected type and authorize the underlying resource on every request. The ID carries no permissions.

| Type      | Public surface                                                                                         | Compatibility                                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `user_`   | Admin user search, audit actor search and the audit detail for a deleted actor                         | Admin user search and the audit `user-id` selector still accept a UUID.                                                  |
| `org_`    | `/portal/o/<id>` and its child routes. The `organization_id` field in the send-invitation Edge request | Existing UUID routes, last-visit cookies and Edge requests still resolve. Newly generated links follow the output below. |
| `file_`   | `fileId` in the storage Edge upload response, confirm request and delete request                       | Confirm and delete also accept the previous UUID. SQL predicates and the object path use the UUID.                       |
| `invite_` | The invitation record `id` returned by the send-invitation Edge endpoint                               | Acceptance continues through the original invitation URL and its bearer code. The app's SQL withdrawal RPC uses a UUID.  |

### Output

One server setting, `public_id_output`, decides how the web app and the Edge Functions write a `user_` or `org_` ID. Every format stays readable whatever the output is, and the setting takes no part in authorization. `file_` and `invite_` IDs do not follow it.

| Output          | What is written                                              |
| --------------- | ------------------------------------------------------------ |
| `prefixed_uuid` | `org_<uuid>`. The default when nobody chose another          |
| `uuid`          | The bare UUID                                                |
| `compact`       | The short ID, or the bare UUID of a row that has none so far |

An Edge Function follows a change on its next request. The web app reads its public settings from a cache of five minutes. An open tab takes the new output the next time it refreshes its server data, and the links it shows until then keep working.

### Operator controls

These functions run only as the database operator. No migration changes a setting, and `upsert_app_setting` refuses every key that starts with `public_id_`, so an App Admin cannot either. Output and generation are independent: going back to `uuid` keeps every short ID and goes on creating new ones.

| Statement                                                    | Effect                                                                                               |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `SELECT identity_private.set_public_id_output('uuid');`      | Changes what is written. Refuses `compact` while a row has no short ID                               |
| `SELECT identity_private.set_public_id_generation(false);`   | New rows are created without a short ID. Turn it on again with `true`                                |
| `SELECT identity_private.fill_organization_public_ids();`    | Gives a short ID to 500 rows that have none and returns how many. Safe to stop and to run many times |
| `SELECT identity_private.fill_profile_public_ids();`         | The same for Users                                                                                   |
| `SELECT * FROM identity_private.count_missing_public_ids();` | How many rows have none                                                                              |

A sign-up or a new Organization never fails because of its short ID. When the random generator is missing, or five IDs in a row were taken, the row is saved without one and `system_logs` receives an error from `trigger.set_public_id`. Repair the cause and run the fill functions.

### Activate and roll back the short IDs

Rehearse first: from the repository root, `node apps/web/tests/operations/test-public-id-rollout.mjs` with Docker and Supabase CLI 3. It fills a copy of the previous schema with synthetic people, applies the migrations, interrupts and resumes the repair, holds a sign-up and a first visit open across the check, and runs without the generator. It deletes the copy at the end.

Then rehearse in a browser with open tabs. Build the current release and the release that is live now, each in its own checkout, with the local Supabase keys and the same `APP_URL`. Stop any server on that port and run, from `apps/web`, `E2E=1 PRIOR_BUILD=<checkout of the live release> npx vitest run tests/operations/public-id-activation.spec.ts`. It serves both builds in turn, turns the short IDs on and off, and removes the setting at the end.

1. Apply the migrations. They change no existing row and send no Realtime notice.
2. Deploy the Edge Functions and the web app, and verify that they read the three formats. Every build that can be a rollback target must read them too: a build from before the short IDs answers "Page not found" to a short link. A tab that is open from an earlier build reloads by itself when it moves to another page.
3. Run each fill function until it returns 0. A batch that fails leaves nothing behind, so run it again. Repairing changes no other column and notifies nobody.
4. Check that `count_missing_public_ids()` returns zeros, and run `set_public_id_output('compact')`.
5. Check again. The first check does not wait for a transaction that was still open, so a row that commits late can lack its short ID. It shows its UUID until you run the fill functions once more.

To roll back, run `set_public_id_output('uuid')` or `set_public_id_output('prefixed_uuid')`. Nothing else is needed: short links that people saved keep working, and new rows keep receiving short IDs. Never drop the column or the registry `identity_private.issued_public_ids`, which is what stops an ID from being issued twice.

### Search by ID

Admin user search and audit search treat text that looks like an ID as an ID: a UUID, or anything that starts with `user_` or `org_`. It matches exactly and is never searched as text, so a person whose name contains that ID does not appear.

An erased account keeps its UUID in the audit log and loses its short ID. The audit log answers every short ID that names nobody, whether it was erased, never existed or is damaged, with the same notice (SQLSTATE `UID01`), and suggests the UUID.

### What does not change

Supabase Data API functions, foreign keys, audit snapshots and Realtime topics keep their existing UUID contracts. The storage confirm request also keeps its polymorphic `entityId` UUID. Each fork owns the resource contract named by `entityType`. Legal pages use slugs. App settings use keys. Organization invitations carry a separate bearer code. Storage paths, upload tokens, cursor tokens, Auth subjects and provider IDs keep their own contracts. A provider value spelled `user_` still needs its provider and issuer context.

## Apply in order

From the repository root, run `node apps/web/tests/operations/test-identity-cutover.mjs` with Docker and Supabase CLI. This isolated local test signs in before expansion and reuses that exact token for reads and writes after both a refused and a successful cutover.

Before the target cutover, record the project, release commit, and the exact migration commands. Rehearse the steps with the release tooling on an authorized non-production project. Verify that it applies and records only phase 1 before the issuer checkpoint. Stage a migration directory ending at 20261227035000, run the approved migration command and verify the target history ends there. Only stage 20261227035001 after the issuer and parity checks. The isolated test deliberately tries the second phase early to prove rejection.

1. **Expand.** Apply [login bindings](../../supabase/migrations/20261227035000_record_external_login_bindings.sql). Existing profiles and Supabase users are joined by their UUID. The Auth triggers record new users and reserve retired subjects. Account deletion still follows the old foreign keys during this phase. Freeze login retirement, profile closure and relinking before expansion. Keep the freeze while a legacy rollback is still an option.
2. **Check the issuer and parity in the target.** Obtain `iss` from a token issued by that project's Supabase Auth through a trusted operator session. Register the exact value using `SELECT identity_private.set_supabase_issuer('<verified-iss>');` as the database operator. Pareto's Auth hook can initialize an empty registry on first trusted issuance in a fresh environment. Check parity with the query below before proceeding.
3. **Switch database authorization.** Apply [app actor resolution](../../supabase/migrations/20261227035001_resolve_the_app_actor.sql). This transaction changes the foreign keys and actor resolution together. It aborts before changing permissions if the database has existing Supabase users and the issuer is missing. Confirm signed-in HTTP reads and writes with an existing token, a new token, and a different organization's token. Check roles, audit attribution, email administration, Storage and Realtime.
4. **Deploy callers.** Deploy the Edge Functions and web app after the database RPCs exist. Keep the old UUID inputs accepted. Complete the checks and choose the tested rollback build before lifting the freeze. Keep smoke-test logins and profiles until the legacy rollback window closes.

Run the parity query as the database operator. For the cutover, investigate any result on an open profile. Phase 1 already reserves the subjects of profiles and provider accounts that were closed before backfill. Reconcile those rows against their closure records and leave their retired bindings in place. The pre-cutover result is the baseline for future checks.

Before any caller emits prefixed IDs, a legacy web build is eligible for rollback only while this query returns zero rows and login retirement has stayed frozen. Once prefixed IDs can reach clients, rule out UUID-only builds even with zero rows. Require each rollback candidate to accept both formats on the public surfaces above. Run the current release's [organization address suite](../../apps/web/tests/e2e/organization-address.spec.ts) against the candidate using the [E2E setup](../../apps/web/tests/e2e/README.md). Verify the same organization opens from an old UUID bookmark and a newly issued `org_` child link. If no compatible candidate passes, fix forward.

A target with pre-existing closures reported below uses binding-aware rollback builds from the first cutover.

```sql
SELECT p.id
FROM public.profiles p
LEFT JOIN auth.users u ON u.id = p.id AND u.deleted_at IS NULL
LEFT JOIN identity_private.logins l
  ON l.issuer_key = 'supabase' AND l.subject = p.id::text
  AND l.user_id = p.id AND l.retired_at IS NULL
WHERE u.id IS NULL OR l.user_id IS NULL
UNION
SELECT user_id FROM identity_private.logins
WHERE user_id IS NOT NULL
  AND (retired_at IS NOT NULL OR issuer_key <> 'supabase' OR subject <> user_id::text);
```

After the first divergent or retired subject, a rollback build must resolve the live binding and use `close_supabase_login_sessions` with the expected subject for admin email changes. If no tested build meets both conditions, fix forward. Keep the binding and tombstones in any recovery. Never restore the old `auth.users` cascades or grant access through the prior subject. Changing the Supabase issuer URL requires a planned cutover. After verifying the new issuer in a separate environment, the database operator updates the `supabase` row in `identity_private.issuers` with the new exact value and a predicate on the previous value. There is one accepted URL per project. Tokens carrying the previous URL must be reissued.

## Lifecycle and access inventory

- **Identity and sessions.** Supabase verifies the token signature. Postgres requires the registered issuer, the `authenticated` audience and role, a non-anonymous and unexpired token, the matching live first-party Supabase session and an active profile. A retired subject or a removed session immediately loses data access. The JWT app role is a navigation hint. Organization permissions come from current memberships.
- **Onboarding and administration.** Supabase signup provisions and binds the profile transactionally. Login, signup, password and email audit triggers attribute events to the app UUID. Email recovery and account administration resolve the current Supabase subject. An invitation requires its bearer code and the current provider-confirmed email. It is independent of login replacement and confers only the invitation's organization role.
- **Storage and Realtime.** File owners, avatar folders and personal topic names use the app UUID. An avatar can remain referenced after its login is gone. Current policies evaluate live app permissions on joins and data requests. Realtime can cache channel authorization on an established connection. Broadcasts carry invalidation events only. Reconnection and data fetches recheck permission.
- **Retention.** Setting the app account inactive pauses access and ends its current Supabase sessions. Reactivation clears sessions created during the suspension. Deleting a Supabase login retires that login and keeps the profile, memberships, consents and files. Owner and admin guards count active accounts with a confirmed, unbanned login as substitutes. Erasing a business account is a separate authorized operation on the profile, followed by removing its provider credentials. The existing last-owner guards still apply to app-account erasure. Business-owned file and activity references cascade on that operation. Consent and other retained references are cleared according to their foreign keys. The append-only audit log keeps the app actor UUID.

## Replacing a login

There is no user-facing linking API. A database operator may call `identity_private.bind_verified_login(issuer, subject, user_id, migration_evidence)` only with an approved and verified correspondence. Store an opaque evidence reference that covers the exact target, issuer and subject. Keep the proof and the human operator's identity in the approved operational record. The function records the database session principal. It permits that principal to retry only the same association. Conflicting associations and retired subjects are refused. Email equality never establishes continuity.

Before retiring anything, verify that the replacement can be provisioned with an available, independently verified address. If the old Supabase login holds the requested address, stop and keep it active. Same-address replacement needs a separately rehearsed provider transfer. Never delete the original login to free its email.

For a same-issuer move, retire the old binding and reserve the new one in the same transaction. Verify that the retirement updates exactly the expected binding before committing:

```sql
BEGIN;
UPDATE identity_private.logins SET retired_at = now()
WHERE issuer_key = 'supabase' AND subject = '<old-subject>'
  AND user_id = '<app-uuid>' AND retired_at IS NULL
RETURNING user_id;
SELECT identity_private.bind_verified_login(
  '<verified-issuer>', '<new-subject>', '<app-uuid>', '<approved-proof-reference>'
);
COMMIT;
```

Complete the provider provisioning for the reserved exact subject using the authorized workflow. Access through the new binding starts when that subject can present a valid session. If provisioning fails after commit, retry for the reserved subject and keep the retired binding retired. Verify access with the new session and denial with the previous token before deleting old credentials. Supabase owns the login in this release. Enabling another provider requires its signed-token verifier, exact issuer and client context, lifecycle integration and the same cross-account tests.

In local tests, `portable-identity.integration.test.ts` exercises both login retirement and replacement with Supabase sessions, plus two distinct issuer bindings, replay, contention, rollback, current permissions and preservation of an aged avatar.

## Recover an incomplete administrator email change

The UI reports when the provider accepted the address change but credential cleanup could not be verified. Use the operation's alert to recover the app UUID and exact expected subject. Check the provider address and confirm that the recorded subject still owns the current binding. With the trusted service-role client, retry `close_supabase_login_sessions` with `p_user_id` and `p_expected_subject` from that operation. If the binding changed, inspect retirement of the previous subject and leave the replacement's credentials in place.
