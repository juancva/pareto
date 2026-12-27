---
description: "RLS in migrations: INSERT/UPDATE policy parity (missing = privilege escalation) and FORCE ROW LEVEL SECURITY on every table."
paths:
  - "supabase/migrations/**"
---

# RLS Policy Hardening

Applies when a migration creates a table or a policy. Patterns: `docs/standards/supabase-rpc-rls.md` section 2.

- **No client write policies** (ADR-0140): write through a function. The next rule is for a fork that adds one.
- **Parity:** a `WITH CHECK` condition on `UPDATE` is also on `INSERT`, and the reverse. Without it, a user who lost access inserts the values that `UPDATE` refuses.
- **Every table has both** `ENABLE` and `FORCE ROW LEVEL SECURITY`. `ENABLE` alone lets the owner of the table skip its policies.

## Where the reason for an exception goes

Not in a `--` comment: the database does not keep it. Two policies that differ on purpose say why in the database, and a test proves the difference:

```sql
COMMENT ON POLICY orders_insert ON public.orders IS 'The total is fixed at creation, so only INSERT checks it.';
```

A decision that is hard to undo is an ADR.
