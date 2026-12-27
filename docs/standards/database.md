# Database (Supabase/Postgres)

Cross-links: `./supabase-rpc-rls.md` (RLS, RPC bodies, response envelopes) | `./frontend-ui.md` (pagination UI).

---

## Naming

Tables plural `snake_case`. Columns `snake_case`. Booleans `is_`/`has_` prefix. Timestamps `_at` (datetime) / `_on` (date-only). Enum values lowercase `snake_case`. Functions `verb_noun` snake_case, params `p_snake_case`.

**PK column:** PK is always `id` (bare). `{entity}_id` is for foreign keys only.

```sql
-- ✅ PK bare id; FK uses {entity}_id
CREATE TABLE invoices (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id), ...
);
-- ❌ invoice_id as PK, stale convention, ambiguous in JOINs
```

**Public identifiers.** Users and Organizations expose `user_` and `org_` followed by 16 random Bitcoin Base58 characters. Store the complete value in a unique, case-sensitive `public_id` column and keep the native UUID as the primary key. Resolve public selectors at system boundaries under the caller's authorization. Accept legacy UUID and prefixed UUID selectors. All business operations continue to use UUIDs. Other resources retain their existing identifier contracts unless a separate decision requires a public alias.

Use `profiles.id` for new relationships that follow the app user’s lifecycle. For records that must survive login deletion, choose the business owner and deletion behavior explicitly (see ADR-0142 for audit history).

**Model business objects, not screens.** One table per independently-changing concept. Apply the one-feature-forward test before finalizing columns.

---

## Primary Keys

```sql
-- ✅ Default for all business / API-exposed tables
id uuid PRIMARY KEY DEFAULT gen_random_uuid()

-- ✅ Exception: bigint IDENTITY, only when ALL three hold:
--   (1) never API/URL-exposed  (2) no FK references  (3) high-volume append-only
id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY

-- ❌ serial / bigserial, use GENERATED ALWAYS AS IDENTITY
```

---

## Column Ordering

Seven semantic groups; audit always last:
`PK` | `Identity` (name/title) | `Relationships + context` (FKs + domain fields together) | `Status / flags` | `Optional` | `Lifecycle timestamps` | `Audit`

FKs are NOT a separate group. `ALTER ADD COLUMN` always appends in Postgres, fix order in `CREATE TABLE` during dev, accept append in prod.

---

## Audit Fields

Every table gets these 6 columns by default. Ask before omitting.

```sql
created_at timestamptz NOT NULL DEFAULT now()
created_by uuid        REFERENCES public.profiles(id)
updated_at timestamptz NOT NULL DEFAULT now()
updated_by uuid        REFERENCES public.profiles(id)
deleted_at timestamptz DEFAULT NULL
deleted_by uuid        REFERENCES public.profiles(id)
```

```sql
-- Auto-update trigger (one reusable fn, applied per table)
-- public.set_updated_at() already exists in the baseline; do not create another one
CREATE TRIGGER set_orders_updated_at BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
```

⚠️ **Trigger gotcha, `profiles` from `auth.users`:** omitting `created_by`/`updated_by` in the INSERT causes silent "Database error creating new user". Always include them, set to `NEW.id`.

⚠️ **Sync trigger gotcha:** use `WHERE user_id = NEW.id` (FK), not `WHERE id = NEW.id` (profiles PK).

Junction tables: include `created_at`, `deleted_at/by`; skip `updated_at/by`.

---

## Column Type Decisions

```sql
-- ✅ Timestamp: NULL = active; captures when + who
deactivated_at timestamptz DEFAULT NULL
-- ❌ Boolean: says yes/no with no history
is_active boolean DEFAULT true

-- ✅ TEXT + CHECK: add values by altering constraint (reversible)
role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin', 'seller'))
-- ❌ ENUM: adding values is irreversible
-- ❌ One boolean per role (is_owner, is_admin): stores combinations that must not exist

-- ✅ Money: whole cents in BIGINT (Stripe-native) or DECIMAL
price_cents BIGINT NOT NULL DEFAULT 0
-- ❌ INTEGER: overflows at 2,147,483,647 cents, about 21.5 million COP
-- ❌ FLOAT: 0.1 + 0.2 ≠ 0.3
```

Financial records are **append-only**, never UPDATE amounts; INSERT corrections referencing the original.

**Status transitions, one owner per change:**

```sql
-- ✅ Guard allowed-from in WHERE; 0 rows = illegal transition
UPDATE invoices SET status = 'paid', paid_at = now()
WHERE id = $1 AND status IN ('sent', 'overdue');
-- ❌ Scattered inline writes: when the rule changes you hunt every caller
```

Route transitions through ONE owning RPC per business action (`mark_invoice_paid`).

**Computed fields:** derive on read by default. Store only when: proven hot, single owning trigger, backfill migration exists, stale-data risk documented. Prefer `GENERATED ALWAYS AS ... STORED` for pure single-table formulas.

---

## Soft Deletes

```sql
-- ✅ Filter active records everywhere
.is('deleted_at', null)
-- ❌ Hard DELETE from application code
```

Hard delete: super-admin RPC only, explicit human authorization + audit log entry before execution.
Exceptions: ephemeral data (OTP/session tokens), GDPR post-retention PII, dev seed cleanup.
New tables derive active state from `deactivated_at IS NULL` and store no `is_active` boolean. `profiles` is the exception: it stores `is_active` next to `deactivated_at`. Only `deactivate_user()` and `reactivate_user()` write that pair. `protect_profile_fields()` rejects a direct write from any role except `service_role`.

---

## Foreign Key Strategy

Every FK requires explicit `ON DELETE`. Document reasoning in the migration.

| Relationship                     | ON DELETE |
| -------------------------------- | --------- |
| Junction tables, files, versions | CASCADE   |
| Financial records                | RESTRICT  |
| Audit `_by` columns              | SET NULL  |

⚠️ `SET NULL` on an append-only table reaches the trigger as an update. `enforce_append_only()` lets it through only for `user_id`, `created_by` and `published_by`, and only when that user no longer exists. If a new append-only table references a user from another column, add the column there, or deleting the user fails (ADR-0085). `audit_logs` is the exception: its `user_id` has no foreign key and never changes, so the row still says who acted after that user is deleted.

⚠️ PostgreSQL CASCADE fires on hard DELETE only, soft-delete cascades require explicit AFTER UPDATE triggers.

---

## Function Security

**ALL functions MUST have `SET search_path = ''`** and qualify every name. A function that clients can call, and each function it calls, also has no dynamic SQL: the scan that finds which tables it reads would miss one, and `pnpm supabase:gen:types` fails and names it.

```sql
-- ✅ SECURITY INVOKER (preferred, runs as caller, inherits RLS)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''

-- ✅ SECURITY DEFINER (bypass RLS)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
-- body: public.table, pg_catalog.now(), public.get_my_actor_id(), no unqualified refs

REVOKE ALL ON FUNCTION public.my_fn() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_fn() TO service_role;
```

⚠️ `REVOKE FROM authenticated` alone is insufficient, `authenticated` inherits grants on `PUBLIC`. Always revoke `PUBLIC` first.

Why the empty path: a function that searches `pg_temp` can be tricked with a temporary object of the expected name. A name without its schema fails when the function runs, not when it is created, so test it. To fix an old function use `ALTER FUNCTION ... SET search_path = ''`, which leaves the body alone.

**Internal functions:** check the caller with `public.assert_internal_role(p_allow_direct)`, never by hand. It accepts `service_role`, `supabase_admin` and `postgres`, and rejects `NULL`. Pass `p_allow_direct => true` only for functions that seeds, migrations or scheduled jobs call: a direct psql connection reports its role as `'none'`, not `NULL` or `'postgres'`. That value is specific to Supabase, so check it again when you upgrade Postgres or the CLI.

**Altering a function safely:**

```sql
-- ✅ Return-type or signature change: DROP old signature, recreate, re-GRANT
DROP FUNCTION IF EXISTS public.my_fn(uuid, text);  -- exact OLD signature
CREATE FUNCTION public.my_fn(...) RETURNS new_type SET search_path = '' AS $$ ... $$;
GRANT EXECUTE ON FUNCTION public.my_fn(...) TO authenticated;
-- ❌ CREATE OR REPLACE with different param count: creates silent overload
-- ❌ CREATE OR REPLACE with different return type: errors; must DROP first
```

DROP removes all grants, always re-GRANT after. Use `RETURNS TABLE(...)` over `RETURNS SETOF` to prevent future column leaks.

---

## Migration Safety

| Risk        | Operations                        | Action                                      |
| ----------- | --------------------------------- | ------------------------------------------- |
| SAFE        | Add nullable col, index, table    | Deploy directly                             |
| CAUTION     | NOT NULL, type change, constraint | 3-step: add-nullable → backfill → constrain |
| DESTRUCTIVE | Drop col/table, rename            | Explicit human authorization required       |

**File naming:** `YYYYMMDDHHMMSS_{action}_{object}.sql` (UTC). Generate: `date -u +%Y%m%d%H%M%S`.

**Before any migration:** check `pg_policies` for RLS dependencies, `pg_depend` for column deps, FK references if dropping.

**A migration that rewrites rows** is tested on rows in the old shape, inserted before it runs. CI migrates before it seeds, so a wrong rewrite can still pass there.

**New object grants** (Supabase 2026: no auto-grant to Data API):

```sql
-- ✅ Every new table: enable and force RLS + explicit grants; missing = 404 / 42501. Clients only read
ALTER TABLE public.your_table ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.your_table FORCE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.your_table TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.your_table TO service_role;
-- anon ONLY with a matching anon-facing RLS policy

-- ✅ New RPC: EXECUTE is no longer auto-granted
REVOKE EXECUTE ON FUNCTION public.your_fn(...) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.your_fn(...) TO authenticated;
```

No client role writes to a table: `authenticated` only reads, `anon` reads only `app_settings` and `legal_pages`, and neither role reads the columns of those two that say who edited (`created_by`, `updated_by`, `deleted_by`). Their `SELECT` is granted per column, so grant each new column too. Every write goes through a function (ADR-0140). `table-privileges.integration.test.ts` fails on any other table grant, and `editor-columns.integration.test.ts` when those columns become readable.

**RLS helper function dependency:**

```sql
SELECT policyname, tablename FROM pg_policies
WHERE qual::text ~* 'fn_name' OR with_check::text ~* 'fn_name';
-- DROP dependent policies → DROP/REPLACE function → RECREATE policies → re-GRANT
```

---

## Indexes

**Mandatory (no measure-first):** every column in RLS `USING` / `WITH CHECK`. RLS runs per-row on every query, missing index = seq scan on every request.

```sql
-- ✅ RLS column + soft-delete partial composite
CREATE INDEX idx_orders_user_active ON orders (user_id) WHERE deleted_at IS NULL;
```

All other indexes: `EXPLAIN ANALYZE` first; add on Seq Scan >10K rows. Composite order: most selective first. Remove unused quarterly via `pg_stat_user_indexes WHERE idx_scan = 0`.

---

## Query Anti-Patterns

Canonical home for the uuid-ILIKE and UNION-split patterns.

```sql
-- ❌ uuid::text ILIKE in OR, no GIN index on runtime cast; poisons all OR branches (Seq Scan)
WHERE al.id::text ILIKE '%jones%' OR al.action ILIKE '%jones%'

-- ✅ UUID pattern detection + exact equality
v_is_uuid := p_search ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
WHERE (v_is_uuid AND al.id = p_search::uuid) OR al.action ILIKE '%' || v_search || '%'

-- ❌ Multi-table ILIKE OR via JOIN, planner abandons GIN on both (~2085ms at 1M rows)
-- ✅ UNION split: each branch uses its own GIN indexes (~210ms, 10x faster)
SELECT al.id FROM audit_logs al WHERE al.action ILIKE '%jones%' UNION
SELECT al.id FROM audit_logs al JOIN profiles p ON al.user_id = p.id WHERE p.first_name ILIKE '%jones%'
```

Other: N+1 (loop query → JOIN or `.in()` ≤100), `select('*')` (name columns), `DISTINCT` (fix the JOIN), UPDATE/DELETE without WHERE, `COUNT(*)` for existence (use `LIMIT 1`).

**Silent RLS UPDATE failure**:

```ts
// ❌ RLS block → HTTP 200 + empty array; error is null
// ✅ Chain .select('id').single() to detect zero-row update
const { data: updated, error } = await supabase
  .from('table').update({...}).eq('id', id).select('id').single();
if (error || !updated) throw new Error('Update failed or blocked by RLS');
```

---

## Count Strategies

| Scenario                      | Strategy                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------- |
| Offset pagination             | Count the matching rows in a CTE, then clamp the page (`get_admin_users`)        |
| Cursor first page + filters   | Separate `COUNT(*)`, cache in frontend, reset on filter change                   |
| Cursor first page, no filters | `pg_class.reltuples` (instant); fallback `COUNT(*)` if result `< 0` (unANALYZEd) |
| Cursor subsequent pages       | Skip; return `null`                                                              |
| Existence check               | `SELECT 1 ... LIMIT 1`, never `COUNT(*)`                                         |

---

## Accent-Insensitive Search

Default for all search RPCs over user-generated text (names, addresses).

```sql
-- ✅ Immutable wrapper (STABLE unaccent() can't be used in index expressions)
CREATE OR REPLACE FUNCTION public.immutable_unaccent(text)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT SET search_path = ''
AS $$ SELECT extensions.unaccent($1) $$;

-- ✅ Functional GIN index (raw-column GIN won't match the query expression)
CREATE INDEX idx_profiles_first_name_trgm
  ON public.profiles USING gin(public.immutable_unaccent(first_name) gin_trgm_ops);

-- ✅ Pre-compute search term once per RPC call
v_search := public.immutable_unaccent(p_search);
WHERE public.immutable_unaccent(first_name) ILIKE '%' || v_search || '%'
-- ❌ Don't unaccent enum/controlled columns (action codes, entity_type)
```

---

## Cursor Pagination SQL

```sql
-- ✅ Keyset: constant time at any depth; +1 row detects has_more
SELECT * FROM products
WHERE (created_at, id) < ($last_ts, $last_id)  -- DESC: use <
ORDER BY created_at DESC, id DESC LIMIT 21;

-- Opaque cursor (never expose raw column values to clients)
encode(convert_to(json_build_object('t', v_last_ts, 'id', v_last_id)::text, 'UTF8'), 'base64')

-- ❌ Bare OFFSET on unbounded sets: 2221ms at 100K depth vs 5ms cursor
```

Response follows the cursor envelope in [supabase-rpc-rls.md](supabase-rpc-rls.md) §3 (`data`, `has_more`, `next_cursor`).

---

## Idempotency and Deduplication

```sql
-- ✅ Idempotency key table for critical mutations (payments, orders, invites)
CREATE TABLE idempotency_keys (key text PRIMARY KEY, result jsonb, created_at timestamptz DEFAULT now());

-- ✅ Partial UNIQUE for soft-delete-aware dedup
CREATE UNIQUE INDEX unique_active_sub ON subscriptions(user_id) WHERE deleted_at IS NULL;

```

When two people can edit the same row, detect the conflict with the `updated_at` the form loaded:

- The RPC takes `p_expected_updated_at timestamptz DEFAULT NULL`, reads the row `FOR UPDATE`, and raises `concurrent_modification` with `ERRCODE = '40001'` when the values differ. Copy `admin_update_user_profile`. When the form can also create the row, no value means "I saw no row": compare with `IS DISTINCT FROM` and take an advisory lock on the key first, because there is no row to lock yet. Copy `upsert_legal_page`.
- The form keeps the `updated_at` from when the edit started, not the newest one that Realtime brings. After its own save it continues from the `updated_at` that the RPC returned. Copy `apps/web/lib/hooks/use-save-user.ts`.
- `toAppError` and `withAction` already turn `40001` into a message for the user.

Handle `23505` (unique violation) with a user-friendly message, not a raw DB error.

---

## Validation: Defense in Depth

| Layer                      | Tool             | When                                   |
| -------------------------- | ---------------- | -------------------------------------- |
| UX feedback                | Zod (app)        | Format, required, range                |
| Single-column integrity    | CHECK constraint | Enum values, non-empty, range          |
| Cross-table business rules | BEFORE trigger   | Queries other tables, raises exception |
| Row-level access           | RLS              | Who can read/write                     |

`TRIM` text input before you check it for emptiness: `' '` is not equal to `''`.

If data corruption equals financial loss, enforce at DB layer. Both layers must agree.

---

## Trigger Naming

`set_{table}_{field}` | `sync_{data}_to_{dest}` | `validate_{constraint}` | `enforce_{policy}` | `announce_{operation}` | `on_auth_user_{event}` / `on_auth_session_{event}` (triggers on `auth` tables)

```sql
-- ✅ WHEN clause: skip when irrelevant column unchanged
CREATE TRIGGER validate_status_transition BEFORE UPDATE ON orders FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION validate_order_status();
-- ❌ CREATE TRIGGER trg1 ... EXECUTE FUNCTION update_stuff();
```

One function per purpose; reuse across tables (`set_updated_at()`).

---

## Tables Written on Every Request

`user_activity` is its own table, not a column in `profiles`: updating `profiles` on each request would rewrite its search indexes every time. It has `fillfactor = 80` and no secondary index, so updates stay in place. Do not add an index on `last_active_at` to sort by it. Three times depend on each other: `touch_user_activity()` writes at most once a minute, the heartbeat calls it every 60 seconds, and the "active now" dot lasts 2 minutes. Keep the dot longer than the heartbeat, or it blinks.

## Batch Limits

DELETE/INSERT: ≤2000 rows/batch. `.in()` filter: ≤100 items (URL length limit).
FK deletion order: junction tables → children → parents → `auth.users` last. Clear nullable FKs before deleting referenced rows.

---

## Search: Progressive Upgrade

Start with ILIKE; upgrade when query time > 200ms.

`< 10K rows` → `ILIKE` | `10K–100K` → `tsvector` + GIN (title=A, desc=B) | `100K+ / fuzzy` → `pg_trgm` GIN

Enforce `minLength >= 3` for pg_trgm inputs. `immutable_unaccent()` is orthogonal, apply at any tier.

---

## Event Logging

| Table                        | Holds                                    | Retention (ADR-0122) |
| ---------------------------- | ---------------------------------------- | -------------------- |
| `audit_logs`                 | Who changed what; append-only            | Kept                 |
| `system_logs`                | Server errors and debug events           | 90 days              |
| `integration_logs`           | Calls to external services               | 90 days              |
| `analytics_events`           | Business events                          | 180 days             |
| `email_logs`, `email_events` | Emails sent, delivery events from Resend | 180 days             |

`organization_invitations` follow the same ADR: 90 days after they were answered, withdrawn or expired.

Write through the `log_*` RPCs, not with a direct INSERT. The exception is an RPC that writes its own audit row: [backend-layers.md](backend-layers.md) § Mutation routing and audit. App wrappers: [observability-logging.md](observability-logging.md).

The append-only trigger allows a delete only when the transaction sets `app.purge_context`, and only on the tables that expire. Only the purge functions set it. This is safe because clients have no `DELETE` grant on those tables: never add one.

`audit_logs` is kept forever and holds the ids of who acted, deleted users included (ADR-0142), IP addresses, and full email addresses after an admin changes one, so an erasure request must also cover it and `user_consents`. How long to keep it is a decision of each fork with its lawyer. That is not built: a fork under GDPR adds it before it has real users.
