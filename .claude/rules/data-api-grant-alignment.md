---
description: "Every new public table/function in a migration needs an explicit GRANT (Supabase no longer auto-exposes to the Data API). Missing GRANT = invisible to the Data API (404 / 42501)."
paths:
  - "supabase/migrations/**"
standards:
  - database/migration-safety
  - supabase/rls-pragmatic
---

# Data API Grant Alignment

Since Supabase's 2026 default change (new projects 2026-05-30, all projects 2026-10-30),
tables/sequences/functions in `public` are NOT auto-exposed to the Data API (PostgREST /
supabase-js / GraphQL). A new object without an explicit GRANT is invisible to the Data API
(typically a 404 "relation does not exist in schema cache"; a partial grant yields `42501`).
This template ships the aligned default (migration
`*_data_api_grant_alignment.sql` revokes the auto-grant default privileges), so every new
Data-API-reachable object MUST be granted explicitly. Forks inherit this rule.

## Trigger

You are creating or editing a file matching `supabase/migrations/*.sql` AND it contains a
`CREATE TABLE` (in `public`) or a `CREATE [OR REPLACE] FUNCTION` (in `public`) intended to
be reachable by client libraries.

## Required with every new table

```sql
ALTER TABLE public.your_table ENABLE ROW LEVEL SECURITY;          -- mandatory, independent of grants
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.your_table TO authenticated;  -- the DML its policies allow
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.your_table TO service_role;   -- CRUD; ALL only with a reason
-- anon ONLY if genuinely public + backed by an anon policy:
-- GRANT SELECT ON TABLE public.your_table TO anon;
-- serial/identity column? grant its sequence too:
-- GRANT USAGE, SELECT ON SEQUENCE public.your_table_id_seq TO authenticated, service_role;
CREATE POLICY ... ;                                               -- at least one
```

## Required with every new client-callable function

```sql
REVOKE EXECUTE ON FUNCTION public.your_fn(...) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.your_fn(...) TO authenticated;   -- + anon only if public
```

## Flag (should-fix)

When a migration adds a `CREATE TABLE public.X` with no `GRANT ... ON TABLE public.X TO`
(authenticated|service_role) in the same file:

```
[data-api-grant: should-fix] New table public.X has no explicit GRANT.
Since Supabase's new default, it will be invisible to the Data API (404 / 42501).
Add GRANT per role (authenticated CRUD, service_role CRUD, anon SELECT only if public)
and ENABLE RLS + at least one policy. See agent-os/standards/database/migration-safety.md.
```

Escalate to `critical` when the table holds user data and a fork would reasonably read it via
supabase-js (the feature silently breaks in production with no compile-time signal).

## Flag for functions (should-fix)

When a migration adds a client-callable `CREATE FUNCTION public.X` with no
`GRANT EXECUTE ON FUNCTION public.X` (the new default no longer auto-grants EXECUTE):

```
[data-api-grant: should-fix] New function public.X has no GRANT EXECUTE.
Default EXECUTE is no longer auto-granted. REVOKE from PUBLIC + GRANT to the roles that call it.
```

## Skip when

- The object is internal-only (trigger function, SECURITY DEFINER helper called only inside
  other functions, a table written exclusively by service_role via RPC). State it in a comment.
- The migration only alters/drops existing objects (no new `CREATE TABLE`/`CREATE FUNCTION`).
- A later statement in the same migration already grants the object.
- Anon-facing grant intentionally omitted for a private table (that is correct least privilege).

## Why this rule exists

The old Supabase default (`ALTER DEFAULT PRIVILEGES ... GRANT ALL TO anon, authenticated`)
made Data API access invisible and automatic. With that default removed, the failure mode
flips: a missing GRANT is silent at migration time and only surfaces as a 404 / `42501` when a client
hits the table. A path-scoped rule at edit time is the cheapest place to catch it, before the
migration ships into a fork.

## Cross-references

- Standard SSoT: `agent-os/standards/database/migration-safety.md` ("New Object Grants")
- Aligned default migration: `supabase/migrations/*_data_api_grant_alignment.sql`
- RLS pragmatics: `agent-os/standards/supabase/rls-pragmatic.md`
- Supabase source: https://supabase.com/docs/guides/api/securing-your-api
