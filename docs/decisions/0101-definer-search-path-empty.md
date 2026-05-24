# ADR-0101: Harden all SECURITY DEFINER functions to search_path = ''

**Status:** Accepted
**Date:** 2026-05-23
**Deciders:** juancva
**Tech:** supabase, database, security
**Supersedes:** none
**Related:** ADR-0034 (column allowlist), ADR-0072 (RLS silent failures)
**Standards:** `agent-os/standards/database/function-security.md`, `agent-os/standards/supabase/security-definer-trigger-bypass.md`

## Context

Pareto ships 50 SECURITY DEFINER functions in `public` (admin RPCs, auth helpers, trigger callbacks, logging primitives). Before this ADR:

- 6 functions used `SET search_path = ''` (broadcast_* x5, protect_profile_fields). Maximum hardening.
- 44 functions used `SET search_path TO 'pg_temp', 'pg_catalog', 'public'`. Partial hardening: the `pg_temp` entry left a search-path-hijacking surface (a low-privilege user can create temporary objects shadowing public names, then call a DEFINER function that resolves bare names against pg_temp first).

The fork-ready release (this iteration) treats fork audience as security-conscious staff engineers. The residual `pg_temp` surface is a documented Postgres footgun (see references). Removing it across all DEFINER functions makes the template defensible by default.

## Decision

All SECURITY DEFINER functions in schema `public` MUST declare `SET search_path = ''`. Function bodies MUST schema-qualify every reference (`public.tabla`, `auth.uid()`, `pg_catalog.now()`).

Applied via migration `20260524011120_harden_definer_searchpath_empty.sql` using `ALTER FUNCTION ... SET search_path = ''` (one statement per function, body untouched).

## Pre-flight verification

Audit (`docs/qa/phase-1-definer-audit-2026-05-23.md`) confirmed every targeted function body already schema-qualifies refs. No body rewrites were needed. Premortem risk (search_path = '' breaks unqualified refs at runtime) was verified false on real signup E2E.

## Strategy: ALTER FUNCTION over CREATE OR REPLACE

`ALTER FUNCTION name(args) SET search_path = ''` changes only the function-local config. The body is not touched. This is safer than `CREATE OR REPLACE FUNCTION ... AS $$ body $$` because:

1. No copy-paste risk on the bodies (some functions are 100+ lines).
2. Idempotent: re-running the migration is a no-op for functions already at search_path = ''.
3. The change is reversible with one `ALTER FUNCTION ... RESET search_path` per function.

## Enforcement for new code

| Surface | Enforcement |
|---|---|
| Migrations | `agent-os/standards/database/function-security.md` (existing) updated to mandate `SET search_path = ''` for ANY new `SECURITY DEFINER` function. PR reviewers check. |
| Migrator agent | `migrator` agent prompt already cites function-security standard. No change. |
| `db-reviewer` agent | Adds `search_path = ''` as a critical check; flags any new DEFINER without it. |
| Forks | New forks inherit this default. Adding a DEFINER without `search_path = ''` would fail review under fork hygiene. |

## Consequences

**Positive:**
- Eliminates `pg_temp` shadowing risk on 44 functions.
- One uniform pattern (all DEFINER functions look the same).
- Body schema-qualification is enforced (auditable via `grep` for bare refs in future PRs).

**Negative:**
- Every new DEFINER function MUST schema-qualify refs. AI-generated code that omits `public.` prefix will fail at runtime. Mitigated by standard + reviewer.
- Functions that legitimately need to resolve unqualified refs (rare; would require `SET search_path TO 'something'` instead) must justify the deviation in code comments.

## Validation

```sql
-- All public DEFINER functions must report proconfig containing search_path=""
SELECT count(*) FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prosecdef = true
  AND NOT ('search_path=""' = ANY(proconfig));
-- Expected: 0
```

Post-migration count: 50/50 functions hardened.

## References

- Postgres docs: search_path security caveats: https://www.postgresql.org/docs/current/sql-createfunction.html
- Supabase guide: function-level search_path: https://supabase.com/docs/guides/database/functions
- Audit report: `docs/qa/phase-1-definer-audit-2026-05-23.md`
- Premortem record: see Phase 1 in `~/.claude/plans/haz-full-review-loop-de-la-majestic-dijkstra.md`
