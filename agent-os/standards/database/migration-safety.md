# Migration Safety Protocol

Classify every migration by risk before executing.

## Risk Classification

| Risk | Operations | Precaution |
|------|-----------|------------|
| SAFE | Add nullable column, add index, add table | Deploy directly |
| CAUTION | Add NOT NULL, modify column type, add constraint | Use 3-step pattern (add nullable, backfill, add constraint) |
| DESTRUCTIVE | Drop column, drop table, rename | Requires backup + approval |

## File Naming

Format: `YYYYMMDDHHMMSS_{action}_{object}.sql` — 14-digit UTC timestamp.

Generate: `date -u +%Y%m%d%H%M%S`

BAD: `00000000000000_`, `20260314_` (missing time), `2026031423_` (truncated)

## Before Any Migration

1. Check dependencies: `SELECT * FROM pg_depend WHERE ...`
2. Check RLS policies that reference the column
3. Check triggers that reference the column
4. Check indexes that include the column
5. If dropping: verify no FK references

## Function Gotchas

### Cannot Change Return Type with CREATE OR REPLACE

`CREATE OR REPLACE FUNCTION` fails if the return type changes. Must DROP first, then re-GRANT.

```sql
-- BAD: fails if return type changed (e.g., UUID → TEXT)
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS TEXT ...  -- was UUID before → ERROR

-- GOOD: drop, recreate, re-grant
DROP FUNCTION IF EXISTS public.get_user_role(UUID);

CREATE FUNCTION public.get_user_role()
RETURNS TEXT
LANGUAGE plpgsql STABLE
SET search_path = pg_catalog, public
AS $$ ... $$;

GRANT EXECUTE ON FUNCTION public.get_user_role() TO authenticated;
```

### RLS Policy Dependency Cascade

When changing or dropping a helper function used in RLS policies, all dependent policies must be dropped first. Otherwise: INSERT may pass via a different policy while UPDATE (with no fallback) returns 406.

```sql
-- Before dropping/replacing a helper function, find all dependent policies:
SELECT policyname, tablename, qual, with_check
FROM pg_policies
WHERE qual::text ~* 'old_function_name'
   OR with_check::text ~* 'old_function_name';

-- Then: DROP dependent policies → DROP/REPLACE function → RECREATE policies
```

## New Object Grants (Data API alignment)

Since Supabase's 2026 default change, tables/sequences/functions in `public` are NOT
auto-exposed to the Data API (PostgREST / supabase-js / GraphQL). A new object without
an explicit GRANT is invisible to the Data API (typically a 404 "relation does not exist
in schema cache"; a partial grant yields `42501 insufficient_privilege`). This template
ships the aligned default (see migration `*_data_api_grant_alignment.sql`): no auto-grant
to `anon` / `authenticated` / `service_role`. Therefore EVERY migration that creates a
Data-API-reachable object MUST grant access explicitly, least-privilege.

```sql
-- New table: enable RLS, grant per role, add policies.
ALTER TABLE public.your_table ENABLE ROW LEVEL SECURITY;

-- anon ONLY if the table is genuinely public-readable (and back it with an anon policy):
GRANT SELECT ON TABLE public.your_table TO anon;

-- authenticated: the DML the table's policies cover (default CRUD; tighter for read-only):
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.your_table TO authenticated;

-- service_role: CRUD (backend/server-side). Use ALL only with a documented reason
-- (e.g. TRUNCATE needed for a retention purge, like the logging tables).
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.your_table TO service_role;

-- If the table has a serial / identity column, its sequence also needs a grant for INSERT:
GRANT USAGE, SELECT ON SEQUENCE public.your_table_id_seq TO authenticated, service_role;

-- New RPC / function exposed to clients (default EXECUTE is no longer auto-granted):
REVOKE EXECUTE ON FUNCTION public.your_fn(...) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.your_fn(...) TO authenticated;  -- + anon only if public
```

Guidance:
- **No anon grant** unless the table has a matching anon-facing policy (genuinely public data).
- **`authenticated` = the commands its policies allow.** RLS gates rows; the grant caps the
  verb. Read-only tables (admin dashboards, append-only logs) get `SELECT` only, not blanket CRUD.
- **`service_role` = CRUD by default.** Broaden (e.g. `ALL` for TRUNCATE) only with a comment
  explaining why.
- RLS is still mandatory and independent of grants: a grant without RLS exposes all rows; RLS
  without a grant leaves the object unreachable by the Data API (404 / `42501`). You need both.

## Rules

- Always test migrations on dev/staging first
- **GRANT explicitly on every new table/function** — Data API access is no longer auto-granted (see "New Object Grants" above); missing GRANT = invisible to the Data API (404 / `42501`)
- **No `GRANT ... TO anon`** unless the table has a matching anon-facing policy (least privilege)
- Include both UP and DOWN migration scripts
- DESTRUCTIVE operations require explicit human approval
- Never rename columns in production -- add new, migrate data, drop old
- **DROP FUNCTION before changing return type** — `CREATE OR REPLACE` does not allow return type changes
- **Re-GRANT after DROP FUNCTION** — DROP removes all grants
- **Audit RLS policy dependencies** before modifying helper functions — use `pg_policies` query above
