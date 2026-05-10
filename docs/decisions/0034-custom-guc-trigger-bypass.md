---
status: accepted
date: 2026-03-29
decision: Use custom GUC app.bypass_trigger instead of set_config('role', 'service_role') for trigger bypass in SECURITY DEFINER functions
---

# ADR-0034: Custom GUC for Trigger Bypass (PG17 Compatibility)

## Context

Admin RPCs (`deactivate_user`, `reactivate_user`, `deactivate_my_account`) need to modify `is_active` on `profiles`, which is protected by the `protect_profile_fields()` trigger. The trigger checks `current_setting('role', true) = 'service_role'` to allow bypass.

> **Note (2026-05-08):** `deactivate_my_account` was dropped via migration `20260508130000_drop_deactivate_my_account.sql`. The custom GUC pattern in this ADR still applies to `deactivate_user(uuid)` and `reactivate_user(uuid)` and any future SECURITY DEFINER function that bypasses `protect_profile_fields`. Decision remains valid.

The established pattern (from `supabase/security-definer-trigger-bypass` standard and `update_member_role`) was `set_config('role', 'service_role', true)` inside SECURITY DEFINER functions.

PostgreSQL 17 (used by Supabase Docker as of 2026-03) restricts `set_config('role', ...)` inside SECURITY DEFINER functions with error: "cannot set parameter 'role' within security-definer function".

## Decision

Replace `set_config('role', 'service_role', true)` with `set_config('app.bypass_trigger', 'true', true)` (custom GUC). Update `protect_profile_fields()` trigger to accept both mechanisms:

```sql
IF current_setting('role', true) = 'service_role'
   OR current_setting('app.bypass_trigger', true) = 'true' THEN
  RETURN NEW;
END IF;
```

## Consequences

- All future SECURITY DEFINER RPCs that modify trigger-protected fields use `app.bypass_trigger`
- The `role = 'service_role'` check remains for backward compatibility (direct DB access, migrations)
- Custom GUCs are not restricted by PG17, so this pattern is forward-compatible
- Transaction-local scope (`true` parameter) ensures the bypass does not leak across requests
- The `supabase/security-definer-trigger-bypass` standard needs updating to document both patterns

## Alternatives Considered

1. **BEGIN...EXCEPTION wrapper**: Restore role in exception handler. Failed: same PG17 restriction applies inside exception blocks.
2. **Check `current_user` instead of role GUC**: Would work (SECURITY DEFINER runs as `postgres`) but is too broad and not granular.
3. **Advisory locks**: Overkill for trigger bypass; better suited for race condition prevention.
