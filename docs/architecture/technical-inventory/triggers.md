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

| Trigger                         | Table           | Event                   | Function                          | Description                                                                                                                                                                                                                                         | File                                                            |
| ------------------------------- | --------------- | ----------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `set_updated_at`                | `organizations` | BEFORE UPDATE           | `set_updated_at()`                | Auto-sets `updated_at = now()`                                                                                                                                                                                                                      | `supabase/migrations/20260315032118_audit_triggers.sql`         |
| `set_updated_at_profiles`       | `profiles`      | BEFORE UPDATE           | `set_updated_at()`                | Auto-sets `updated_at = now()`                                                                                                                                                                                                                      | `supabase/migrations/20260315032118_audit_triggers.sql`         |
| `set_updated_at_app_settings`   | `app_settings`  | BEFORE UPDATE           | `set_updated_at()`                | Auto-sets `updated_at = now()`                                                                                                                                                                                                                      | `supabase/migrations/20260315032118_audit_triggers.sql`         |
| `set_audit_user`                | `organizations` | BEFORE INSERT OR UPDATE | `set_audit_user()`                | Populates `created_by`/`updated_by` from `auth.uid()`; COALESCE preserves pre-set values from SECURITY DEFINER callers                                                                                                                              | `supabase/migrations/20260315032118_audit_triggers.sql`         |
| `set_audit_user_profiles`       | `profiles`      | BEFORE INSERT OR UPDATE | `set_audit_user()`                | Same as above                                                                                                                                                                                                                                       | `supabase/migrations/20260315032118_audit_triggers.sql`         |
| `set_audit_user_app_settings`   | `app_settings`  | BEFORE INSERT OR UPDATE | `set_audit_user()`                | Same as above                                                                                                                                                                                                                                       | `supabase/migrations/20260315032118_audit_triggers.sql`         |
| `on_auth_user_created`          | `auth.users`    | AFTER INSERT            | `auto_create_profile()`           | Creates org + profile on signup; inserts `email`, `first_name` (from `raw_user_meta_data`), sets `org_role = 'owner'` directly; SECURITY DEFINER — sets `created_by = NEW.id` directly because `auth.uid()` may be NULL during Supabase signup flow | `supabase/migrations/20260315032118_audit_triggers.sql`         |
| `protect_profile_fields`        | `profiles`      | BEFORE UPDATE           | `protect_profile_fields()`        | Prevents non-service-role callers from modifying `app_role`, `org_role`, `organization_id`, `is_active`, `onboarding_completed_at`, `deleted_at`, or `deleted_by`; service_role is exempt for admin operations                                      | `supabase/migrations/20260315040000_review_fixes.sql`           |
| `broadcast_app_settings_update` | `app_settings`  | AFTER UPDATE            | `broadcast_app_settings_change()` | Broadcasts a Realtime event on every `app_settings` row update so connected clients can invalidate cached settings; consumed by `use-realtime-app-settings` hook                                                                                    | `supabase/migrations/20260329033458_app_settings_broadcast.sql` |
| `set_notifications_updated_at`  | `notifications` | BEFORE UPDATE           | `set_updated_at()`                | Auto-sets `updated_at = now()` on every notifications row update                                                                                                                                                                                    | `supabase/migrations/20260329034049_notifications.sql`          |
| `set_legal_pages_updated_at`    | `legal_pages`   | BEFORE UPDATE           | `set_updated_at()`                | Auto-sets `updated_at = now()` on every legal_pages row update                                                                                                                                                                                      | `supabase/migrations/20260405*_legal_pages.sql`                 |
| `broadcast_profile_update`      | `profiles`      | AFTER UPDATE            | `broadcast_profile_change()`      | Broadcasts Realtime event to user-scoped channel `user:{id}:profile` so connected clients invalidate cached profile; SECURITY DEFINER, `SET search_path = ''`, REVOKE from all roles                                                                | `supabase/migrations/20260410014505_profiles_broadcast.sql`     |
| `broadcast_admin_users_change`  | `profiles`      | AFTER INSERT OR UPDATE OF app_role, is_active, deactivated_at OR DELETE | `broadcast_admin_users_change()` | Broadcasts Realtime event to `admin-users-updates` channel on admin-relevant profile changes; SECURITY DEFINER, `SET search_path = ''`, REVOKE from all roles; `RETURN COALESCE(NEW, OLD)` for DELETE support | `supabase/migrations/20260410014541_admin_users_broadcast.sql`  |
| `broadcast_audit_log_insert`    | `audit_logs`    | AFTER INSERT            | `broadcast_audit_log_insert()`    | Broadcasts Realtime event to `admin-audit-logs-updates` channel on new audit log entry; INSERT-only (append-only table); SECURITY DEFINER, `SET search_path = ''`, REVOKE from all roles                                                            | `supabase/migrations/20260410014612_audit_logs_broadcast.sql`   |
| `broadcast_legal_pages_change`  | `legal_pages`   | AFTER INSERT OR UPDATE OR DELETE | `broadcast_legal_pages_change()` | Broadcasts Realtime event to `legal-pages-updates` channel on legal page changes; SECURITY DEFINER, `SET search_path = ''`, REVOKE from all roles; `RETURN COALESCE(NEW, OLD)` for DELETE support                                              | `supabase/migrations/20260410014641_legal_pages_broadcast.sql`  |

## Triggers (P1 — Pending)

| Trigger     | Table             | Event                      | Function         | Description                                                      |
| ----------- | ----------------- | -------------------------- | ---------------- | ---------------------------------------------------------------- |
| _(planned)_ | Any audited table | AFTER INSERT/UPDATE/DELETE | `audit_change()` | Generic compliance trigger capturing old/new JSON to `audit_log` |

## Related Standards

- See `agent-os/standards/database/event-logging.md`
