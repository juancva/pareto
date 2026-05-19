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
| `set_updated_at`                | `push_tokens`   | BEFORE UPDATE           | `set_updated_at()`                | Auto-sets `updated_at = now()` on every push_tokens row update                                                                                                                                                                                      | `supabase/migrations/20260519015130_squashed_baseline.sql`      |
| `set_updated_at`                | `user_files`    | BEFORE UPDATE           | `set_updated_at()`                | Auto-sets `updated_at = now()` on every user_files row update                                                                                                                                                                                       | `supabase/migrations/20260519015130_squashed_baseline.sql`      |
| `set_audit_user`                | `organizations` | BEFORE INSERT OR UPDATE | `set_audit_user()`                | Populates `created_by`/`updated_by` from `auth.uid()`; COALESCE preserves pre-set values from SECURITY DEFINER callers                                                                                                                              | `supabase/migrations/20260315032118_audit_triggers.sql`         |
| `set_audit_user_profiles`       | `profiles`      | BEFORE INSERT OR UPDATE | `set_audit_user()`                | Same as above                                                                                                                                                                                                                                       | `supabase/migrations/20260315032118_audit_triggers.sql`         |
| `set_audit_user_app_settings`   | `app_settings`  | BEFORE INSERT OR UPDATE | `set_audit_user()`                | Same as above                                                                                                                                                                                                                                       | `supabase/migrations/20260315032118_audit_triggers.sql`         |
| `on_auth_user_created`          | `auth.users`    | AFTER INSERT            | `auto_create_profile()`           | Creates org + profile on signup; inserts `email`, `first_name` (from `raw_user_meta_data`), sets `org_role = 'owner'` directly; SECURITY DEFINER — sets `created_by = NEW.id` directly because `auth.uid()` may be NULL during Supabase signup flow | `supabase/migrations/20260315032118_audit_triggers.sql`         |
| `protect_profile_fields`        | `profiles`      | BEFORE UPDATE           | `protect_profile_fields()`        | Prevents non-service-role callers from modifying `app_role`, `org_role`, `organization_id`, `is_active`, `onboarding_completed_at`, `deleted_at`, or `deleted_by`; exempt when `current_setting('app.bypass_trigger', true) = 'true'` (custom GUC set by SECURITY DEFINER admin RPCs per ADR-0034) or `current_setting('role', true) = 'service_role'` | `supabase/migrations/20260315040000_review_fixes.sql`           |
| `broadcast_app_settings_update` | `app_settings`  | AFTER UPDATE            | `broadcast_app_settings_change()` | Broadcasts a Realtime event on every `app_settings` row update so connected clients can invalidate cached settings; consumed by `use-realtime-app-settings` hook                                                                                    | `supabase/migrations/20260329033458_app_settings_broadcast.sql` |
| `set_notifications_updated_at`  | `notifications` | BEFORE UPDATE           | `set_updated_at()`                | Auto-sets `updated_at = now()` on every notifications row update                                                                                                                                                                                    | `supabase/migrations/20260329034049_notifications.sql`          |
| `set_legal_pages_updated_at`    | `legal_pages`   | BEFORE UPDATE           | `set_updated_at()`                | Auto-sets `updated_at = now()` on every legal_pages row update                                                                                                                                                                                      | `supabase/migrations/20260405*_legal_pages.sql`                 |
| `broadcast_profile_update`      | `profiles`      | AFTER UPDATE            | `broadcast_profile_change()`      | Broadcasts `profile_updated` Realtime event to user-scoped channel `user:{id}:profile` so connected clients invalidate cached profile; SECURITY DEFINER, `SET search_path = ''`, REVOKE from all roles; `private=true` on send (migration `20260515225949` ACL); Consumer: `packages/hooks/src/use-realtime-profile.ts` | `supabase/migrations/20260410014505_profiles_broadcast.sql`     |
| `broadcast_admin_users_change`  | `profiles`      | AFTER INSERT OR UPDATE OF app_role, is_active, deactivated_at OR DELETE | `broadcast_admin_users_change()` | Broadcasts `user_updated` Realtime event to `admin-users-updates` channel on admin-relevant profile changes; SECURITY DEFINER, `SET search_path = ''`, REVOKE from all roles; `RETURN COALESCE(NEW, OLD)` for DELETE support; channel restricted to `service_role` publish only via `realtime.messages` ACL policy (migration `20260516195038`); Consumer: `apps/web/lib/hooks/use-realtime-admin-users.ts` | `supabase/migrations/20260410014541_admin_users_broadcast.sql`  |
| `broadcast_audit_log_insert`    | `audit_logs`    | AFTER INSERT            | `broadcast_audit_log_insert()`    | Broadcasts `audit_log_created` Realtime event to `admin-audit-logs-updates` channel on new audit log entry; INSERT-only (append-only table); SECURITY DEFINER, `SET search_path = ''`, REVOKE from all roles; channel restricted to `service_role` publish only via `realtime.messages` ACL policy (migration `20260516195038`); Consumer: `packages/hooks/src/use-realtime-admin-audit-logs.ts` | `supabase/migrations/20260410014612_audit_logs_broadcast.sql`   |
| `broadcast_legal_pages_change`  | `legal_pages`   | AFTER INSERT OR UPDATE OR DELETE | `broadcast_legal_pages_change()` | Broadcasts `legal_page_changed` Realtime event to `legal-pages-updates` channel on legal page changes; SECURITY DEFINER, `SET search_path = ''`, REVOKE from all roles; `RETURN COALESCE(NEW, OLD)` for DELETE support; Consumers: (1) `packages/hooks/src/use-realtime-legal-pages.ts` (admin, React Query invalidation), (2) `apps/web/app/legal/legal-realtime-watcher.tsx` (public, `router.refresh()`) | `supabase/migrations/20260410014641_legal_pages_broadcast.sql`  |

| `append_only_audit_logs`       | `audit_logs`         | BEFORE UPDATE OR DELETE | `enforce_append_only()` | Raises ERRCODE 42501 on any UPDATE or DELETE; ensures audit log immutability for forensic integrity. | `supabase/migrations/20260522230314_slice2_db_hardening.sql` |
| `append_only_email_logs`       | `email_logs`         | BEFORE UPDATE OR DELETE | `enforce_append_only()` | Same as above, applied to email_logs (GDPR + ops compliance). | `supabase/migrations/20260522230314_slice2_db_hardening.sql` |
| `append_only_integration_logs` | `integration_logs`   | BEFORE UPDATE OR DELETE | `enforce_append_only()` | Same as above, applied to integration_logs. | `supabase/migrations/20260522230314_slice2_db_hardening.sql` |
| `append_only_system_logs`      | `system_logs`        | BEFORE UPDATE OR DELETE | `enforce_append_only()` | Same as above, applied to system_logs. | `supabase/migrations/20260522230314_slice2_db_hardening.sql` |
| `append_only_analytics_events` | `analytics_events`   | BEFORE UPDATE OR DELETE | `enforce_append_only()` | Same as above, applied to analytics_events. | `supabase/migrations/20260522230314_slice2_db_hardening.sql` |
| `append_only_user_consents`    | `user_consents`      | BEFORE UPDATE OR DELETE | `enforce_append_only()` | Same as above, applied to user_consents (GDPR Article 7 immutability). | `supabase/migrations/20260522230314_slice2_db_hardening.sql` |

**Trigger function `enforce_append_only()`:** Raises `'Table % is append-only; UPDATE and DELETE are not permitted'` (ERRCODE 42501). Defense-in-depth: even if a future migration adds an UPDATE policy, the trigger raises before data changes. Added in slice 2 hardening (S2-D01). Standard: `agent-os/standards/database/trigger-naming.md`.

## Triggers (P1 — Pending)

| Trigger     | Table             | Event                      | Function         | Description                                                      |
| ----------- | ----------------- | -------------------------- | ---------------- | ---------------------------------------------------------------- |
| _(planned)_ | Any audited table | AFTER INSERT/UPDATE/DELETE | `audit_change()` | Generic compliance trigger capturing old/new JSON to `audit_log` |

## Realtime Broadcast ACL (`realtime.messages` policies)

Two RLS policies on `realtime.messages` lock down who can publish to Realtime broadcast channels. Added in Phase `feat/security-pareto-template-hardening`.

| Policy | Migration | Rule | Effect |
| ------ | --------- | ---- | ------ |
| `realtime_broadcast_private` | `20260515225949_realtime_admin_topics_acl.sql` | Requires `private = true` on every broadcast message sent via `realtime.send()` | Prevents unauthenticated or cross-tenant listeners from subscribing to arbitrary channels |
| `realtime_admin_topics_service_role_only` | `20260516195038_narrow_protect_profile_fields_bypass.sql` | Topic name matches `admin-%` pattern → only `service_role` may publish | Ensures admin-facing channels (`admin-users-updates`, `admin-audit-logs-updates`) cannot be poisoned by authenticated non-admin callers |

**Why this matters:** Without these policies an authenticated user could publish fake `user_updated` or `audit_log_created` events to admin channels, potentially triggering cache invalidation or UI glitches in other admin sessions. Standard: `agent-os/standards/supabase/realtime-broadcast-hardening.md`.

## Related Standards

- See `agent-os/standards/database/event-logging.md`
- See `agent-os/standards/supabase/realtime-broadcast-hardening.md`
