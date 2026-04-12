---
TITLE: SQL Gotchas Discovered in Review Rounds
AI_CONTEXT: Load when writing or reviewing SQL functions, especially text input handling and RLS configuration.
DEPENDENCIES:
  - ../../database/supabase-foundation.md
TECH: [supabase]
---

# SQL Gotchas

## TRIM Before Empty String Check

User input can contain whitespace-only strings (`' '`, `'  '`) that pass `= ''` checks without TRIM. Always TRIM first.

```sql
-- BAD: ' ' (space) passes the empty check
IF p_first_name = '' THEN
  v_first_name := NULL;
END IF;

-- GOOD: TRIM first, then check
v_first_name := TRIM(p_first_name);
IF v_first_name = '' THEN
  v_first_name := NULL;
END IF;
```

**Applies to:** Any RPC that accepts text input from users (`update_my_profile`, `auto_create_profile`, etc.)

## FORCE ROW LEVEL SECURITY

`ENABLE ROW LEVEL SECURITY` does NOT apply to the table owner (`postgres`). The owner bypasses all policies unless `FORCE ROW LEVEL SECURITY` is also set.

```sql
-- Required for tables where postgres might execute queries
-- (via SECURITY DEFINER functions, triggers, or direct psql)
ALTER TABLE public.system_logs FORCE ROW LEVEL SECURITY;
```

**Applies to:** Tables with sensitive data accessed by SECURITY DEFINER functions (system_logs, audit trails, financial records).

**Discovery:** Round 6 review found `system_logs` was missing FORCE, allowing table owner to bypass the service-role-only policy.
