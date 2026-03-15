---
TITLE: Database Triggers Inventory
AI_CONTEXT: DRY Guard -- check before creating any new database trigger.
DEPENDENCIES:
  - ./db-functions.md
  - ../../database/supabase-foundation.md
TECH:
  - supabase
  - nextjs
STATUS: active
---

# Database Triggers Inventory

Full rationale for trigger design (SECURITY DEFINER, COALESCE patterns): `docs/database/supabase-foundation.md#3-trigger-functions`.

## Triggers (P0 — Shipped)

| Trigger | Table | Event | Function | Description | File |
|---------|-------|-------|----------|-------------|------|
| `set_updated_at_tenants` | `tenants` | BEFORE UPDATE | `set_updated_at()` | Auto-sets `updated_at = now()` | `supabase/migrations/2026031503*` |
| `set_updated_at_profiles` | `profiles` | BEFORE UPDATE | `set_updated_at()` | Auto-sets `updated_at = now()` | `supabase/migrations/2026031503*` |
| `set_updated_at_roles` | `roles` | BEFORE UPDATE | `set_updated_at()` | Auto-sets `updated_at = now()` | `supabase/migrations/2026031503*` |
| `set_updated_at_user_roles` | `user_roles` | BEFORE UPDATE | `set_updated_at()` | Auto-sets `updated_at = now()` | `supabase/migrations/2026031503*` |
| `set_updated_at_app_settings` | `app_settings` | BEFORE UPDATE | `set_updated_at()` | Auto-sets `updated_at = now()` | `supabase/migrations/2026031503*` |
| `set_audit_user_tenants` | `tenants` | BEFORE INSERT OR UPDATE | `set_audit_user()` | Populates `created_by`/`updated_by` from `auth.uid()`; COALESCE preserves pre-set values from SECURITY DEFINER callers | `supabase/migrations/2026031503*` |
| `set_audit_user_profiles` | `profiles` | BEFORE INSERT OR UPDATE | `set_audit_user()` | Same as above | `supabase/migrations/2026031503*` |
| `set_audit_user_roles` | `roles` | BEFORE INSERT OR UPDATE | `set_audit_user()` | Same as above | `supabase/migrations/2026031503*` |
| `set_audit_user_user_roles` | `user_roles` | BEFORE INSERT OR UPDATE | `set_audit_user()` | Same as above | `supabase/migrations/2026031503*` |
| `set_audit_user_app_settings` | `app_settings` | BEFORE INSERT OR UPDATE | `set_audit_user()` | Same as above | `supabase/migrations/2026031503*` |
| `on_auth_user_created` | `auth.users` | AFTER INSERT | `auto_create_profile()` | Creates matching row in `profiles` on signup; SECURITY DEFINER — sets `created_by = NEW.id` directly because `auth.uid()` may be NULL during Supabase signup flow | `supabase/migrations/2026031503*` |

## Triggers (P1 — Pending)

| Trigger | Table | Event | Function | Description |
|---------|-------|-------|----------|-------------|
| _(planned)_ | Any audited table | AFTER INSERT/UPDATE/DELETE | `audit_change()` | Generic compliance trigger capturing old/new JSON to `audit_log` |

## Related Standards

- See `agent-os/standards/database/event-logging.md`
