# ADR-0128: Align Data API grants with Supabase's new default

**Status:** Accepted  
**Date:** 2026-06-07  
**Cross-ref:** ADR-0011 (RLS pragmatic), ADR-0072 (RLS silent failures), ADR-0095/0096 (DB dump + post-squash hardening), `agent-os/standards/database/migration-safety.md`

---

## Context

Supabase changed a long-standing default: tables in the `public` schema are no longer
auto-exposed to the Data API (PostgREST / supabase-js / GraphQL). Previously every project
shipped, via `pg_dump`, this block:

```sql
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES   TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
```

so every new object was reachable automatically. The new default removes those grants; a new
object without an explicit GRANT returns `42501` and is invisible to client libraries.

**Rollout:** 2026-05-30 for new projects, 2026-10-30 enforced on all existing projects.

Pareto's squashed baseline (`20260524035451`) captured the OLD default privileges. So a fork
created today would re-introduce the old auto-grant behavior, and after 2026-10-30 the template
would be out of step with how a fresh Supabase project behaves. Pareto is RPC-first (the
frontend never calls `.from()` on base tables), so the runtime is not at risk, but the template
should ship the aligned posture so forks inherit it instead of the deprecated one.

Sources: https://supabase.com/docs/guides/api/securing-your-api ,
https://github.com/orgs/supabase/discussions/45329

## Decision

Ship migration `20260607120000_data_api_grant_alignment.sql` that brings the schema to the
new Supabase default, plus codify the explicit-grant pattern so future objects stay aligned.

**Migration (three sections, forward-only + idempotent):**

1. **Default privileges** (`FOR ROLE postgres`): `REVOKE ALL` on tables/sequences/functions
   from `anon`, `authenticated`, `service_role`, and `EXECUTE` on functions from `PUBLIC`.
   This matches a pristine new project's empty default ACL. Affects only objects created
   AFTER the migration, so nothing existing breaks. `FOR ROLE supabase_admin` defaults are
   Supabase-internal and present in pristine projects too, so they are left untouched.
2. **anon table ACLs:** revoke `anon` from every user table; re-grant `SELECT` only on the two
   tables with an anon-facing policy (`app_settings`, `legal_pages`).
3. **authenticated table ACLs:** `ALL` -> `SELECT, INSERT, UPDATE, DELETE` on user-data tables;
   read-only tables (`user_activity` and the append-only log tables) get `SELECT` only.

**Codification (so new objects stay aligned):**

- `agent-os/standards/database/migration-safety.md` gains a "New Object Grants" section.
- `.claude/rules/data-api-grant-alignment.md` (path-scoped to `supabase/migrations/**`) flags a
  new `CREATE TABLE` / client-callable `CREATE FUNCTION` without an explicit grant.

## Deliberately NOT changed (and why)

- **`service_role` grants:** tuned per-table by the logging-hardening migrations
  (`20260531213337`, `20260601010317`), which keep a broader DML floor on log tables as the
  trusted boundary. Reducing service_role in bulk would regress that hardening. Left as-is.
- **Log / append-only tables' `authenticated` grant:** already `SELECT`-only from the hardening
  migrations. Not loosened back to CRUD.
- **`hypopg_*` objects:** hypopg extension artifacts, not user data. Out of scope.
- **`GRANT USAGE ON SCHEMA public`:** unchanged by Supabase's new default; not touched.
- **Function EXECUTE grants:** Pareto already revokes PUBLIC and grants explicitly (the
  `scaffold-db-function` skill and the function least-privilege migration `20260531032538`
  enforce this). The gap was tables + default privileges, not functions.

## Consequences

- A fresh fork's schema now matches a pristine new Supabase project: no auto-grant to
  `anon`/`authenticated`/`service_role`; every Data-API-reachable object is granted explicitly.
- The alignment survives future squashes: `pg_dump` captures the tightened ACLs and the cleaned
  default privileges, so a re-squashed baseline will not re-introduce the old auto-grant block.
- **New cost for migration authors:** creating a Data-API-reachable table/function now requires
  an explicit GRANT. Covered by the standard + the path-scoped rule, so the requirement is
  caught at edit time rather than as a `42501` in production.

## Verification

`supabase db reset` clean; seed succeeds; 674 unit tests, 7 RLS integration tests, and 2 admin
integration tests pass against the migrated DB. Post-reset checks confirm: anon has `SELECT` only
on `app_settings`/`legal_pages`; authenticated is CRUD on user-data tables and `SELECT` on
read-only tables; the `FOR ROLE postgres` default ACL in `public` is empty for the three API roles.
