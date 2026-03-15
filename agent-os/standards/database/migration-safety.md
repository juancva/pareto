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

## Rules

- Always test migrations on dev/staging first
- Include both UP and DOWN migration scripts
- DESTRUCTIVE operations require explicit human approval
- Never rename columns in production -- add new, migrate data, drop old
- **DROP FUNCTION before changing return type** — `CREATE OR REPLACE` does not allow return type changes
- **Re-GRANT after DROP FUNCTION** — DROP removes all grants
- **Audit RLS policy dependencies** before modifying helper functions — use `pg_policies` query above
