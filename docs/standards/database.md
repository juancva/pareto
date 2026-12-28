# Database (Supabase/Postgres)

Tables, columns, functions, migrations and indexes. Policies, response shapes and realtime are in [supabase-rpc-rls.md](supabase-rpc-rls.md).

## Naming

- Tables are plural `snake_case`. Columns are `snake_case`. Booleans start with `is_` or `has_`. Timestamps end in `_at`, dates without time in `_on`. Stored option values are lowercase `snake_case`.
- Functions are `verb_noun` and their parameters start with `p_`.
- The primary key is always `id`. `{entity}_id` is only for foreign keys.
- One table for each concept that changes on its own. Model business objects, not screens.

**Public identifiers.** Users and Organizations expose `user_` and `org_` followed by 16 random Bitcoin Base58 characters. Store the complete value in a unique, case-sensitive `public_id` column and keep the native UUID as the primary key. Resolve public selectors at system boundaries under the caller's authorization. Accept legacy UUID and prefixed UUID selectors. All business operations continue to use UUIDs. Other resources keep their existing identifiers.

**Who a row belongs to.** Reference `profiles.id`, not `auth.users`: the Profile is the permanent identity and a login can be replaced. For a record that must survive the deletion of a user, choose its owner and its deletion behavior explicitly.

## Columns

**Primary key:** `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`. Use `bigint GENERATED ALWAYS AS IDENTITY` only when the id is never exposed in an API or URL, nothing references it, and the table is append-only with a high volume. Never `serial`.

**Order:** primary key, identity (name, title), foreign keys together with the domain fields, status, optional fields, lifecycle timestamps, audit fields. Postgres appends a column added later, and that is fine.

**Audit fields.** Every table gets these six. Ask before you leave one out. A junction table skips `updated_at` and `updated_by`.

```sql
created_at timestamptz NOT NULL DEFAULT now(),
created_by uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
updated_at timestamptz NOT NULL DEFAULT now(),
updated_by uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
deleted_at timestamptz DEFAULT NULL,
deleted_by uuid        REFERENCES public.profiles(id) ON DELETE SET NULL
```

Two trigger functions already exist: `set_updated_at()` and `set_audit_user()`, which fills `created_by` and `updated_by`. Do not write another.

**Types:**

- State with a moment: `deactivated_at timestamptz`, where `NULL` means active. A boolean keeps no history.
- One of several values: `text` with a `CHECK`. An `ENUM` value cannot be removed, and one boolean for each role stores combinations that must not exist.
- Money: whole cents in `bigint`. `integer` overflows at about 21.5 million COP and `float` does not add up.
- Trim text input before you check that it is not empty: `' '` is not equal to `''`.

**Computed values** are derived when you read them. Store one only when the read is proven slow, one trigger owns it and a migration backfills it. For a formula over one row use `GENERATED ALWAYS AS ... STORED`.

**Integrity lives in the database.** Zod gives feedback in the form. A `CHECK` protects one row, and a `BEFORE` trigger protects a rule that needs other tables. When bad data means lost money, the rule must be in the database.

## Changing and deleting rows

**Status changes** go through one RPC for each business action, such as `mark_invoice_paid`. It names the allowed previous states in the `WHERE`, and 0 rows means the change was not allowed:

```sql
UPDATE public.invoices SET status = 'paid', paid_at = pg_catalog.now()
WHERE id = p_id AND status IN ('sent', 'overdue');
```

**Financial records are append-only.** Never update an amount: insert a correction that references the original.

**Soft delete.** Application code sets `deleted_at` and every read filters it. A hard delete is only for a restricted RPC, with explicit human authorization and an audit row first. Exceptions: short-lived data such as codes and tokens, personal data after its retention period, and seed cleanup.

A new table derives its active state from `deactivated_at IS NULL` and stores no `is_active`. `profiles` is the exception: it stores both, and only `deactivate_user()` and `reactivate_user()` write them. `protect_profile_fields()` rejects any other write, except from `service_role`. A function that owns a protected column names it in `app.bypass_columns` just for its update, as `deactivate_user()` does.

**Foreign keys** always say `ON DELETE`: `CASCADE` for junction tables, files and versions, `RESTRICT` for financial records, `SET NULL` for the audit `_by` columns.

- `CASCADE` runs only on a hard delete. A soft delete that must reach the children needs its own trigger.
- On an append-only table, `SET NULL` reaches the trigger as an update. `enforce_append_only()` allows it only for `user_id`, `created_by` and `published_by`, and only when that user no longer exists. If a new append-only table references a user from another column, add the column there, or deleting the user fails.
- `audit_logs.user_id` has no foreign key and never changes, so the row still says who acted after that user is deleted.
- Delete junction tables first, then children, parents and `profiles`. The login in `auth.users` is a separate delete, because nothing cascades between it and `profiles`.

Delete and insert at most 2,000 rows in each batch.

**Duplicates.** Critical mutations such as payments, orders and invitations need an idempotency key with a unique constraint. For a rule that ignores deleted rows, use a partial index: `CREATE UNIQUE INDEX ... WHERE deleted_at IS NULL`.

**Two people editing the same row.** Detect the conflict with the `updated_at` that the form loaded:

- The RPC takes `p_expected_updated_at timestamptz` with no default, so that no caller can skip the check, reads the row `FOR UPDATE`, and raises `concurrent_modification` with `ERRCODE = '40001'` when the values are different, compared with `IS DISTINCT FROM`. Copy `admin_update_user_profile`. When the form can also create the row, the argument has a default, and no value means "I saw no row": take an advisory lock on the key first, because there is no row to lock yet. Copy `upsert_legal_page`. A row without `updated_at` compares the value that the person saw, as `update_member_role` does with the role.
- The form keeps the `updated_at` from when the edit started, not the newest one that Realtime brings. After its own save it continues from the `updated_at` that the RPC returned. Use `useEditVersion` (`packages/hooks/src/use-edit-version.ts`) and show `ConflictDialog`.
- `toAppError` already turns `40001`, and the unique violation `23505`, into a message for the user.

## Function security

Every function has `SET search_path = ''` and qualifies every name: a function that searches `pg_temp` can be tricked with a temporary object of the expected name. A name without its schema fails when the function runs, not when it is created, so test it. To fix an old function use `ALTER FUNCTION ... SET search_path = ''`, which leaves the body alone. `scripts/verify-post-squash-hardening.sql` checks only the `SECURITY DEFINER` ones.

A function that clients can call, and each function it calls, has no dynamic SQL: the scan that finds which tables it reads would miss one, and `pnpm supabase:gen:types` fails and names it.

Prefer `SECURITY INVOKER`, which keeps the policies of the caller. Use `SECURITY DEFINER` only to bypass them on purpose, and check the caller first.

**Internal functions** check the caller with `public.assert_internal_role(p_allow_direct)`, never by hand. It accepts `service_role`, `supabase_admin` and `postgres`, and rejects `NULL`. Pass `p_allow_direct => true` only for functions that seeds, migrations or scheduled jobs call: a direct psql connection reports its role as `'none'`, not `NULL` or `'postgres'`. That value is specific to Supabase, so check it again when you upgrade Postgres or the CLI.

**Changing the parameters or the return type** needs `DROP FUNCTION` with the exact old signature, then `CREATE` and the grants again, because the drop removes them. `CREATE OR REPLACE` with other parameters silently creates a second function. Return `TABLE(...)` instead of `SETOF`, so a new column does not leak.

## Migrations

| Risk        | Operations                             | Action                                            |
| ----------- | -------------------------------------- | ------------------------------------------------- |
| Safe        | Nullable column, index, table          | Deploy directly                                   |
| Caution     | `NOT NULL`, change of type, constraint | Three steps: add as nullable, backfill, constrain |
| Destructive | Drop or rename of a column or a table  | Explicit human authorization                      |

- Never edit, join or delete a migration that already ran in a hosted project: a schema dump loses function revokes, policies outside `public`, cron jobs and the rows of `app_settings`.
- Create the file with `pnpm supabase:migration:new <verb_object>`. A function or view that already exists starts from its newest definition and names it: [testing-tooling.md](testing-tooling.md), "One SQL comment is required".
- Before you drop or rename something, look for policies (`pg_policies`), dependencies (`pg_depend`) and foreign keys that use it. To replace a helper that policies use, drop those policies, replace the function, and create the policies and grants again.
- Test a migration that rewrites rows on rows in the old shape, inserted before it runs. CI migrates before it seeds, so a wrong rewrite can still pass there.
- After a change, run `pnpm supabase:migration:up`, `pnpm supabase:gen:types` and the integration tests, and call the changed function as a user who may and as one who may not.

### New object grants

New objects in `public` give client roles and `service_role` nothing, so a missing grant shows up only when somebody calls the object, as a 404 or `42501`. Put the grants in the same migration.

```sql
ALTER TABLE public.your_table ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.your_table FORCE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.your_table TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.your_table TO service_role;

REVOKE EXECUTE ON FUNCTION public.your_fn(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.your_fn(uuid) TO authenticated;
```

- `FORCE` makes the owner of the table pass the policies too. Superusers and roles with `BYPASSRLS`, such as `service_role`, still skip them.
- A table that clients read also needs a `SELECT` policy. Grant to `anon` only what a visitor needs, with a policy for `anon`.
- Clients only read tables and write through functions. With direct writes each rule was repeated in the grants, the policies and the function, and the copy that somebody forgot was the way in. `table-privileges.integration.test.ts` fails on any other grant.
- `anon` reads only `app_settings` and `legal_pages`. `SELECT` on those two is granted by column, without the ones that say who edited (`created_by`, `updated_by`, `deleted_by`), so grant each new column too. `editor-columns.integration.test.ts` fails when those three become readable.
- Revoke from `PUBLIC` too. `REVOKE ... FROM authenticated` alone does nothing against a grant to `PUBLIC`, which `authenticated` inherits.
- A function that clients may call gets a row in `callable-functions.integration.test.ts`.
- A function that clients must not reach: `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated`, and its signature in the `d1_no_anon_no_auth` list of `scripts/verify-post-squash-hardening.sql`.
- A table that clients must not reach: grant only `service_role`. If its name does not explain why, use `COMMENT ON TABLE`.

### Triggers

A name starts with a verb that says what the trigger does: `set_`, `sync_`, `validate_`, `enforce_`, `record_`. Those on `auth` tables are `on_auth_user_{event}` and `on_auth_session_{event}`. Add `WHEN (OLD.status IS DISTINCT FROM NEW.status)` when only one column matters.

## Indexes

Index every column that a policy uses, without measuring first: the policy runs on each row. For soft-deleted tables make it partial: `ON public.orders (user_id) WHERE deleted_at IS NULL`.

For any other index run `EXPLAIN ANALYZE` first, and add it when a sequential scan reads more than 10,000 rows. In a composite index put the columns compared with `=` first, then the range or the sort.

**`user_activity` has no secondary index on purpose.** It is written on almost every request, so it is a separate table: updating `profiles` instead would rewrite its search indexes every time. It has `fillfactor = 80`, so updates stay in place. Do not index `last_active_at` to sort by it. Three times depend on each other: `touch_user_activity()` writes at most once a minute, the heartbeat calls it every 60 seconds, and the "active now" dot lasts 2 minutes. Keep the dot longer than the heartbeat, or it blinks.

## Query anti-patterns

- `id::text ILIKE` inside an `OR`: no index serves the cast, and it makes the whole `OR` a sequential scan. Detect the UUID pattern and compare with `=`.
- An `ILIKE` with `OR` across joined tables: the planner drops the search indexes of both. Write one branch for each table and put them together with `UNION`, as the count of `get_admin_audit_logs` does.
- `DISTINCT` to hide duplicates: fix the join.
- One query for each item of a loop: use a join, or `.in()` with at most 100 items, because the list travels in the URL.
- `COUNT(*)` to know if something exists: use `SELECT 1 ... LIMIT 1`.

## Search

A search over text that people write ignores accents, through `public.immutable_unaccent()`. An index can use it because it is immutable, and `extensions.unaccent()` is not.

```sql
CREATE INDEX idx_customers_name_trgm ON public.customers
  USING gin (public.immutable_unaccent(name) extensions.gin_trgm_ops);

v_search := public.immutable_unaccent(p_search);
... WHERE public.immutable_unaccent(name) ILIKE '%' || v_search || '%'
```

The index and the query must use the same expression. Compute the search term once, and escape `\`, `%` and `_` in it first. A trigram index needs at least 3 characters. Add it when the search takes more than 200 ms: a table under 10,000 rows works without it. Copy the search block of `get_admin_users`.

## Pages and counts

Use offset pages only for bounded admin tables. A feed that grows uses a cursor, whose cost does not depend on the depth:

```sql
WHERE (created_at, id) < (v_cursor_ts, v_cursor_id)
ORDER BY created_at DESC, id DESC LIMIT v_page_size + 1
```

The extra row says if there are more. The cursor travels encoded in base64. Copy `get_admin_audit_logs`; the response keys are in [supabase-rpc-rls.md](supabase-rpc-rls.md) section 3.

| Total of                      | How                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------ |
| Offset pages                  | Count the matching rows, then clamp the page (`get_admin_users`)                                 |
| First cursor page, filtered   | A separate `COUNT(*)`                                                                            |
| First cursor page, unfiltered | `pg_class.reltuples`, which is instant. Below 0 the table has no statistics: count, with a limit |
| Later cursor pages            | Return `null`. The client keeps the first total until a filter changes                           |

## Log tables

| Table                        | Holds                                    | Kept     |
| ---------------------------- | ---------------------------------------- | -------- |
| `audit_logs`                 | Who changed what                         | Forever  |
| `system_logs`                | Server errors and debug events           | 90 days  |
| `integration_logs`           | Calls to external services               | 90 days  |
| `analytics_events`           | Business events                          | 180 days |
| `email_logs`, `email_events` | Emails sent, delivery events from Resend | 180 days |

`organization_invitations` go 90 days after they were answered, withdrawn or expired, because they keep the address of someone who may have no account. `user_consents` and `audit_logs` are evidence and never expire.

Write through the `log_*` RPCs, not with a direct `INSERT`. The exception is an RPC that writes its own audit row: [backend-layers.md](backend-layers.md), "Mutation routing and audit".

The append-only trigger allows a delete only on the tables that expire, and only when the transaction sets `app.purge_context`, which only the purge functions do. This is safe because clients have no `DELETE` grant on those tables: never add one.

`audit_logs` holds the ids of who acted, deleted users included, IP addresses, and both full email addresses after an admin changes one, because a masked address cannot show if someone took over the account. So an erasure request must also cover it and `user_consents`. How long to keep it is a decision of each fork with its lawyer. That is not built: a fork under GDPR adds it before it has real users.
