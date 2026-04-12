---
ID: ADR-0017
TITLE: current_setting('role', true) Returns 'none' for Direct psql Connections
AI_CONTEXT: Load when writing role-guard checks in SECURITY DEFINER functions or any PL/pgSQL function that reads current_setting('role')
DEPENDENCIES: []
---

# 0017. current_setting('role', true) Returns 'none' for Direct psql Connections

**Date:** 2026-03-15
**Status:** accepted

## Context and Problem Statement

Several SECURITY DEFINER functions (e.g., `log_event`) need to verify the caller is `service_role` or a trusted system connection. We check `current_setting('role', true)` for this. During `supabase db reset`, the seed file calls `log_event()` via a direct psql connection (the postgres superuser), and the role check was blocking it.

## Considered Options

- **Add `'none'` to the allow-list** — allow direct psql by including the value it returns
- **Use `session_user` instead** — check `session_user = 'postgres'` for direct connections
- **Skip the defense-in-depth check** — rely on the GRANT alone (already revoked from `authenticated`)

## Decision Outcome

**Chosen:** Add `'none'` to the allow-list — `current_setting('role', true)` returns `'none'` (not `NULL`, not `'postgres'`) for direct psql connections used by seeds and migration runners.

The full allow-list for system-context role guards:
```sql
IF current_setting('role', true) IS NOT NULL
   AND current_setting('role', true) NOT IN ('service_role', 'supabase_admin', 'postgres', 'none') THEN
  RAISE EXCEPTION 'service_role required' USING ERRCODE = '42501';
END IF;
```

### Consequences

- Seeds and migrations run cleanly without needing special exemptions
- Any function that checks `current_setting('role', true)` must include `'none'` or direct psql callers will be wrongly rejected
- `'none'` is a Supabase-specific GUC value — verify behavior if upgrading Supabase versions
