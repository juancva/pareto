# Database (Supabase/Postgres)

## Naming

Tables are plural `snake_case`. Columns are `snake_case`. Booleans start with `is_` or `has_`. Timestamps end in `_at`, dates without time in `_on`. Stored option values are lowercase `snake_case`.

A URL, a reply or an export shows the `public_id` of a User or an Organization, never the UUID. Resolve it at the boundary with the permissions of the caller: the id grants nothing.

Reference `profiles.id`, never `auth.users`: a login can be replaced. The exception is what must leave with one login, such as `password_tries`.

## Columns

A table whose rows people edit gets the six audit columns of `user_files`. Ask before you leave one out.

- One of several values: `text` with a `CHECK`. An `ENUM` value cannot be removed, and one boolean for each role stores combinations that must not exist.
- Money: whole cents in `bigint`. `integer` overflows at about 21.5 million COP and `float` does not add up.

When bad data means lost money, a constraint or trigger holds the rule: one that lives only in Zod is skipped by calling the API.

## Changing and deleting rows

A status change is one RPC for each business action. Its `UPDATE` names the allowed previous states in the `WHERE`, and 0 rows means refused.

**Financial records are append-only.** Never update an amount: insert a correction that references the original.

Delete business rows by setting `deleted_at`, and filter it in every read. A hard delete needs explicit human authorization and an audit row first.

A new table stores `deactivated_at` and no `is_active`: `profiles` stores both only as an exception.

A new column of an append-only table that references a user goes in the list of `enforce_append_only()`, or deleting that user fails.

A payment, an order or any critical creation needs an idempotency key with a unique constraint. Never retry `invite_to_organization` automatically: each call sends an email and cancels the earlier link.

- An RPC that edits a row takes `p_expected_updated_at` with no default, reads the row `FOR NO KEY UPDATE` and raises `40001` when it differs. Copy `admin_update_user_profile`; when the form can also create the row, copy `upsert_legal_page`.
- The form sends the `updated_at` from when the edit started, never the newest one from Realtime. Use `useEditVersion`, `saveVersioned` and `ConflictDialog`.

## Function security

The API can call every function in `public`. A helper goes in `private`, which no browser role can use.

A function in `public` that only the server calls checks it with `assert_internal_role()`, never by hand. Pass `p_allow_direct => true` only for functions that seeds, migrations or scheduled jobs call.

Return `TABLE(...)` and not `SETOF`, so a new column does not leak.

## Migrations

- In Pareto, change an object in the migration that creates it, and recreate the hosted test project after the owner agrees. In a project made from Pareto, never edit, join or delete a migration that already ran in a hosted project: a schema dump loses function revokes, policies outside `public`, cron jobs and the rows of `app_settings`.
- Test a migration that rewrites rows on rows in the old shape, inserted before it runs. CI migrates before it seeds, so a wrong rewrite can still pass there.

### New object grants

Add `FORCE ROW LEVEL SECURITY` to a new table. A test asks for it only when the table has an `organization_id`.

When a client must read a table, grant `SELECT` by column, so that a column added later stays private.

## Indexes

Keep `ACTIVE_FOR_MS` (the "active now" dot) longer than the interval of `ActivityHeartbeat` and of `touch_user_activity()`, or the dot blinks.

## Query anti-patterns

A search across joined tables reads the matching ids into an array first, as `get_admin_audit_logs` does: one `OR` over both tables uses no search index.

## Search

A search over text that people write uses `immutable_unaccent()` and `search_pattern()`. Copy the search of `get_admin_users`.

## Pages and counts

Offset pages only for bounded admin tables; a feed that grows uses a cursor. Copy `get_admin_audit_logs`.
