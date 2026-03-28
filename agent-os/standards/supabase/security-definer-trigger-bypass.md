# SECURITY DEFINER Does Not Bypass PostgREST Role GUC

SECURITY DEFINER functions run as the function owner (postgres), but the PostgREST `role` GUC remains set to the original caller (`authenticated`, `anon`). Triggers that check `current_setting('role', true)` to allow service_role bypass will still block SECURITY DEFINER functions called by authenticated users.

## The problem

```sql
-- Trigger checks the role GUC for bypass
CREATE FUNCTION protect_fields() RETURNS TRIGGER AS $$
BEGIN
  IF current_setting('role', true) = 'service_role' THEN
    RETURN NEW;  -- bypass for admin operations
  END IF;
  IF NEW.sensitive_field IS DISTINCT FROM OLD.sensitive_field THEN
    RAISE EXCEPTION 'Cannot change sensitive_field';
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

-- SECURITY DEFINER function updates the protected field
CREATE FUNCTION admin_update(p_id uuid, p_value text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  -- This UPDATE fires the trigger above
  -- Trigger sees role = 'authenticated' (NOT 'service_role')
  -- RAISES EXCEPTION even though this function runs as postgres
  UPDATE my_table SET sensitive_field = p_value WHERE id = p_id;
END; $$;
```

## Why it happens

PostgreSQL SECURITY DEFINER changes the **effective user** (for privilege checks and RLS). PostgREST sets GUC variables (`role`, `request.jwt.claims`, etc.) at the **connection level** before calling the function. SECURITY DEFINER does not reset these GUC variables.

| What changes with SECURITY DEFINER | What stays the same |
|---|---|
| `current_user` (becomes function owner) | `current_setting('role')` (PostgREST GUC) |
| RLS policy evaluation (bypassed as owner) | `current_setting('request.jwt.claims')` |
| Object privileges (full owner access) | `auth.uid()` (reads JWT claims) |

## The fix

Inside the SECURITY DEFINER function, temporarily set the role GUC before the UPDATE:

```sql
-- BAD: UPDATE fires trigger, trigger blocks it
UPDATE my_table SET sensitive_field = p_value WHERE id = p_id;

-- GOOD: temporarily bypass, then restore
PERFORM set_config('role', 'service_role', true);  -- true = transaction-local
UPDATE my_table SET sensitive_field = p_value WHERE id = p_id;
PERFORM set_config('role', 'authenticated', true);  -- restore
```

The `true` parameter scopes the change to the current transaction. After the function returns and the transaction commits, the next request gets a fresh GUC from PostgREST.

## Rules

- When a SECURITY DEFINER function needs to UPDATE a column protected by a trigger that checks `current_setting('role')`, use `set_config` to temporarily bypass
- Always restore the original role after the UPDATE (`set_config('role', 'authenticated', true)`)
- The function MUST have its own authorization checks before the bypass (the trigger is defense-in-depth, not the primary guard)
- Document the bypass with a comment explaining why it is needed
- `auth.uid()` is NOT affected by `set_config('role', ...)` because it reads from JWT claims, not the role GUC

## When this applies

- Any project using PostgREST (Supabase) with SECURITY DEFINER functions
- Specifically when combining field-protection triggers with admin RPCs that modify those fields
- Blueprint example: `update_member_role()` needs to set `org_role` on `profiles`, but `protect_profile_fields()` trigger blocks `org_role` changes for non-service-role callers
