# Function Security

ALL PostgreSQL functions MUST have explicit `SET search_path`. Without it: security vulnerabilities, non-deterministic behavior, and hard-to-reproduce bugs across environments.

## Why This Matters

PostgreSQL resolves unqualified names using `search_path`. If a function doesn't set it explicitly, an attacker (or misconfigured environment) can place objects in a schema that gets resolved first, hijacking function behavior. This applies to ALL functions -- not just `SECURITY DEFINER`.

## BAD

```sql
-- Missing search_path — vulnerable to schema hijacking
CREATE OR REPLACE FUNCTION public.get_user_stats(p_user_id uuid)
RETURNS TABLE(total_orders int, total_spent numeric)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY SELECT count(*)::int, sum(amount)
  FROM orders WHERE user_id = p_user_id;
END;
$$;
```

## GOOD: Helper Functions (SECURITY INVOKER)

```sql
-- INVOKER: runs as the calling user, inherits their RLS
CREATE OR REPLACE FUNCTION public.calculate_totals(p_values numeric[])
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  RETURN (SELECT sum(v) FROM unnest(p_values) AS v);
END;
$$;
```

## GOOD: Privileged Functions (SECURITY DEFINER)

```sql
-- DEFINER: runs as the function owner (superuser-level)
-- pg_temp FIRST to prevent temp object hijacking
CREATE OR REPLACE FUNCTION public.get_user_stats(p_user_id uuid)
RETURNS TABLE(total_orders int, total_spent numeric)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  RETURN QUERY SELECT count(*)::int, sum(amount)
  FROM orders WHERE user_id = p_user_id;
END;
$$;

-- Restrict who can call it
REVOKE ALL ON FUNCTION public.get_user_stats(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_user_stats(uuid) TO authenticated;
```

## Two Patterns Summary

| Type | `SET search_path` | Why |
|------|-------------------|-----|
| SECURITY INVOKER | `pg_catalog, public` | Deterministic resolution, no elevation |
| SECURITY DEFINER | `pg_temp, pg_catalog, public` | `pg_temp` first blocks temp object hijacking |

## Rules

- Every function MUST include `SET search_path` -- no exceptions
- SECURITY DEFINER functions: always `REVOKE ALL ... FROM PUBLIC` + `GRANT EXECUTE` to specific roles
- SECURITY DEFINER functions: always `pg_temp` first in `search_path`
- Prefer SECURITY INVOKER unless the function needs to bypass RLS or access restricted schemas
- When reviewing existing functions missing `search_path`, flag as `[improvement: critical]`
- Cross-references: `supabase/rpc-first` (function design), `database/naming-data-model` (function naming)
