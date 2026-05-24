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
-- search_path = '' eliminates ALL implicit schemas (no pg_temp, no public);
-- body MUST schema-qualify every reference (public.tabla, pg_catalog.now(), auth.uid())
CREATE OR REPLACE FUNCTION public.get_user_stats(p_user_id uuid)
RETURNS TABLE(total_orders int, total_spent numeric)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY SELECT pg_catalog.count(*)::int, pg_catalog.sum(amount)
  FROM public.orders WHERE user_id = p_user_id;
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
| SECURITY DEFINER | `''` (empty) | Forces full schema-qualification; eliminates `pg_temp` AND `public` shadowing surface entirely. ADR-0101. |

## RETURNS TABLE Narrowing

Prefer `RETURNS TABLE(...)` over `RETURNS SETOF tablename`. Narrowing the return type prevents future columns from leaking and reduces payload size.

```sql
-- BAD: exposes ALL columns, including future sensitive ones
CREATE OR REPLACE FUNCTION public.get_app_settings()
RETURNS SETOF public.app_settings
LANGUAGE plpgsql STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY SELECT * FROM public.app_settings;
END;
$$;

-- GOOD: explicit column list — new columns don't auto-expose
CREATE OR REPLACE FUNCTION public.get_app_settings()
RETURNS TABLE(key text, value jsonb, description text)
LANGUAGE plpgsql STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY SELECT s.key, s.value, s.description FROM public.app_settings s;
END;
$$;
```

When to use `RETURNS SETOF`: only for internal/admin functions where the caller needs all columns and the table schema is stable.

## Signature Mismatch Gotcha

`CREATE OR REPLACE FUNCTION` only replaces a function with the **exact same parameter signature**. If you change the number of parameters, PostgreSQL creates a **second overloaded function** — the original remains. This silently creates two functions with different behavior.

```sql
-- BAD: Creates a 3-param OVERLOAD instead of replacing the 5-param original
CREATE OR REPLACE FUNCTION upsert_setting(p_key text, p_value jsonb, p_desc text) ...

-- GOOD: Match the original signature exactly, or DROP first
DROP FUNCTION IF EXISTS public.upsert_setting(text, jsonb, text, text, boolean);
CREATE OR REPLACE FUNCTION upsert_setting(p_key text, p_value jsonb, p_desc text, p_type text, p_public boolean) ...
```

When fixing a function in a later migration: always match the original parameter list, or `DROP FUNCTION IF EXISTS` with the old signature first.

## REVOKE from PUBLIC — Critical Gotcha

`REVOKE EXECUTE FROM authenticated` alone is insufficient. Named roles (`anon`, `authenticated`) **inherit** any grant given to `PUBLIC`. If `PUBLIC` retains `EXECUTE`, the revoke from named roles has no effect.

```sql
-- BAD: PUBLIC grant remains active; anon + authenticated still inherit EXECUTE
REVOKE EXECUTE ON FUNCTION public.log_event() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.log_event() TO service_role;

-- GOOD: revoke from PUBLIC first, then name the target role explicitly
REVOKE ALL ON FUNCTION public.log_event() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_event() TO service_role;
```

Verify after running: check `proacl` in `pg_proc` to confirm no `=X` (PUBLIC) entry remains:

```sql
SELECT proname, proacl FROM pg_proc WHERE proname = 'log_event';
-- proacl should show only: {postgres=X/postgres, service_role=X/postgres}
-- NOT: {=X/postgres, ...}  ← this means PUBLIC still has EXECUTE
```

This pattern is critical for SECURITY DEFINER functions that write to audit/log tables, as `authenticated` users calling them directly enables audit log tampering.

## Rules

- Every function MUST include `SET search_path` -- no exceptions
- SECURITY DEFINER functions: always `REVOKE ALL ... FROM PUBLIC, anon, authenticated` + `GRANT EXECUTE` to specific roles. Never `REVOKE FROM authenticated` alone.
- SECURITY DEFINER functions: always `SET search_path = ''` (empty). Body MUST schema-qualify every ref (`public.tabla`, `pg_catalog.now()`, `auth.uid()`). ADR-0101.
- SECURITY INVOKER functions: `SET search_path = pg_catalog, public` is acceptable (deterministic, no elevation).
- Prefer SECURITY INVOKER unless the function needs to bypass RLS or access restricted schemas
- When reviewing existing functions missing `search_path`, flag as `[improvement: critical]`
- When reviewing a new SECURITY DEFINER function without `SET search_path = ''`, flag as `[improvement: critical]`
- Cross-references: `supabase/rpc-first` (function design), `database/naming-data-model` (function naming), `supabase/audit-log-rpc` (logging function grants), ADR-0101 (search_path hardening migration)
