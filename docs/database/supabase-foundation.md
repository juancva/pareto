---
TITLE: Supabase Foundation
AI_CONTEXT: Load when working on database schema, migrations, RLS policies, trigger functions, or Supabase configuration. Complete reference for all DB setup shipped in P0.
DEPENDENCIES:
  - ../architecture/technical-inventory/db-functions.md
  - ../architecture/technical-inventory/triggers.md
  - ../product/roadmap-ideas.md
TECH: [supabase, database]
---

# Supabase Foundation

Reference for all database infrastructure shipped in P0. Covers extensions, tables, triggers, RPCs, RLS, logging, and environment setup.

**Migration files:** `supabase/migrations/2026031503*` (P0 foundation), `20260328*` (roles/profiles/consents), `20260329014601` (storage architecture), `20260329014925` (admin RPCs), `20260329015900` (storage WITH CHECK fix), `20260329021412` (PG17 GUC bypass fix), `20260329022618` (avatar URL path validation), `20260329033458` (app_settings broadcast trigger), `20260329033722` (email_logs table + log_email RPC), `20260329034049` (notifications table + 4 RPCs), `20260329040048` (create_notification RPC), `20260330054244` (get_admin_audit_logs cursor-paginated RPC), `20260330062549` (audit_logs cursor index on (created_at DESC, id DESC)), `20260330160552` (restore security guards: protect_profile_fields + update_member_role dropped during PG17 migration), `20260331035653` (FORCE RLS on user_consents + user_files), `20260331035654` (search_path hardening on all existing RPC and trigger functions), `20260403172956` (align list RPC response envelopes: data/total_pages/page_size standard + flatten audit log cursor envelope), `20260403190421` (get_admin_users sort params + pg_trgm GIN indexes on profiles), `20260403222749` (fix get_admin_users sort allowlist: add is_active; REVOKE anon grant on get_my_notifications), `20260403231645` (add total_count to get_admin_audit_logs response envelope), `20260403234733` (add UUID/ID search to get_admin_users and get_admin_audit_logs), `20260404002819` (audit_logs count optimization: skip count on cursor pages, pg_class.reltuples for unfiltered), `20260404004621` (UUID search fix: replace id::text ILIKE with UUID detection + exact equality), `20260404005021` (GIN UNION split COUNT: separate audit_logs and profiles conditions for GIN BitmapOr activation), `20260404013626` (accent-insensitive search infrastructure: unaccent extension, immutable_unaccent() wrapper, functional GIN indexes), `20260404013709` (RPCs accent-insensitive search: wrap all ILIKE with immutable_unaccent() in get_admin_audit_logs and get_admin_users), `20260404044911` (wrap auth.uid() in SELECT for 7 RLS policies — query-planner optimization, one-time evaluation per statement), `20260405210055` (JSONB shape validation on `update_brand_settings`: required keys `appName`/`primaryColor`/`fontFamily`/`borderRadius` with type + range checks; `primaryColor` must match `#RRGGBB` hex regex; `borderRadius` 0-16; `logoPath` optional string or null; RPC now returns `{id, name, brand_settings}`), `20260409004028` (push_tokens table + RLS; notification_type enum; register_push_token RPC; upgrade notification RPCs to SECURITY DEFINER with json return types), `20260409233649` (stripe_webhook_events idempotency table + check_and_record_webhook_event RPC; backend-layer scaffold for ADR-0062), `20260412204401` (search_path hardening: `SET search_path = ''` on 10 SECURITY DEFINER functions that previously used the non-empty form — bulk_insert_notifications, delete_stale_push_tokens, get_my_notifications, get_push_tokens_for_users, get_unread_notification_count, mark_all_notifications_read, mark_notification_read, register_push_token, get_alert_email, get_legal_page), `20260412211135` (anon grants security fix: REVOKE anon from 14 privileged functions — 5 logging RPCs now require `authenticated`; 9 admin RPCs retain only `authenticated` + `service_role`; DoS vector + fake-audit-trail risk eliminated for forkable template), `20260507154906` (remove onboarding wizard feature: drops `complete_onboarding()` RPC and related columns; forks needing first-login flows should re-introduce from prior baseline), `20260510193122` (add `theme_preference` column to `profiles`; default `light`; `get_my_profile` and `update_my_profile` updated to read/write the field; CHECK constraint enforces `IN ('light', 'dark', 'system')`), `20260515225949` (realtime broadcast ACL: adds `realtime_broadcast_private` RLS policy on `realtime.messages` — requires `private = true` on every broadcast send, preventing cross-tenant eavesdropping), `20260516195038` (realtime admin topic ACL: adds `realtime_admin_topics_service_role_only` RLS policy on `realtime.messages` — restricts publishing to `admin-%` topics to `service_role` only; also narrows `protect_profile_fields` bypass to validate GUC value is exactly `'true'`), `20260517163000` (security hardening iter-5: FORCE ROW LEVEL SECURITY on `push_tokens`; 8 FKs to `auth.users` changed from CASCADE/RESTRICT to ON DELETE SET NULL — `analytics_events.user_id`, `audit_logs.user_id`, `notifications.created_by`, `notifications.updated_by`, `user_consents.created_by`, `user_files.created_by`, `user_files.deleted_by`, `user_files.updated_by`), `20260517163827` (storage entity_type allowlist: adds `is_valid_entity_type(text)` helper and integrates the check into `create_user_file` + `confirm_user_file` — direct RPC callers can no longer bypass the Edge Function with arbitrary entity_type values; raises ERRCODE 22023 on invalid; ADR-0090 post-review-loop hardening), `20260518004403` (security hardening iter-6 Wave 2: `get_push_tokens_for_users` RPC adds `current_setting('role')` gate matching sibling `delete_stale_push_tokens` pattern; REVOKEs anon + authenticated grants, retains `service_role` only — previously any caller could enumerate push tokens by UUID and downstream-spam pushes via Expo public endpoint), `20260519015130` (squashed baseline: re-squashes the prior `20260518185121` baseline plus 2 forward migrations into a single canonical file. Absorbs: P0 grant closure on `create_notification` + `log_analytics_event` with `assert_internal_role(p_allow_direct => true)` gate + REVOKE from anon/authenticated; 2 SELECT policies on `realtime.messages` (`"Admin realtime topics"`, `"Profile topic owner only"`) restoring read ACL parity with publish ACL added in `20260515225949`; DROP `stripe_webhook_events` table + `check_and_record_webhook_event` RPC per ADR-0094. Closes DEBT-015: forks clone a single migration without the insecure-window between original baseline and forward fix. ADR-0095.), `20260523190000` (harden `protect_profile_fields` search_path: `SET search_path = 'pg_temp', 'pg_catalog', 'public'` -> `SET search_path = ''` + fully qualified `pg_catalog.*` refs; eliminates `pg_temp`/`public` shadowing surface; the protect_profile_fields hardening migration; standard: `supabase/security-definer-trigger-bypass`), `20260525185828` (welcome email idempotency: adds `user_id` to `email_logs`, `delivery_delayed` to status CHECK, `email_logs_welcome_per_user` partial unique index on `(user_id) WHERE template = 'welcome'`, `has_welcome_email(p_user_id)` RPC, updates `log_email` to 8-arg signature), `20260525194545` (email_events table: `email_events` append-only table with `svix_id` UNIQUE for dedup, `record_email_event()` RPC, `get_email_delivery_status()` RPC, `append_only_email_events` trigger), `20260531011802` (post-squash security hardening, ADR-0096: re-applies REVOKEs that `pg_dump` dropped — `upsert_legal_page` (the only one pg_dump actually re-GRANTed to anon+authenticated; restores Wave 3F) plus belt-and-suspenders REVOKEs on 8 logging/notification SECURITY DEFINER functions; re-creates `realtime.messages` topic SELECT policies and avatar storage write policies; guard wired into `scripts/squash-to-main.sh` via `scripts/verify-post-squash-hardening.sql`)

---

## 1. Extensions

| Extension                  | Purpose                                            | Status                | Notes                                                                                                                        |
| -------------------------- | -------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `pg_trgm`                  | Trigram similarity for fast ILIKE and fuzzy search | Shipped               | Schema: `extensions`                                                                                                         |
| `pg_stat_statements`       | Query performance monitoring                       | Shipped               | Default schema                                                                                                               |
| `unaccent`                 | Strip diacritics for accent-insensitive search     | Shipped               | Schema: `extensions`. Wrapped by `immutable_unaccent()` (IMMUTABLE) for GIN index expressions                                |
| `index_advisor` + `hypopg` | Index recommendations                              | Shipped (hosted only) | Guarded: local Docker doesn't have these — wrapped in `DO $$ BEGIN ... EXCEPTION WHEN OTHERS THEN` to skip silently on local |

**`moddatetime` removed (round 6):** All `updated_at` handling uses the custom `set_updated_at()` trigger function. `moddatetime` was unused and removed via `DROP EXTENSION IF EXISTS moddatetime`.

**Guarded extension pattern** — use this for any extension unavailable in Docker:

```sql
DO $$ BEGIN
  CREATE EXTENSION IF NOT EXISTS hypopg;
  CREATE EXTENSION IF NOT EXISTS index_advisor;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'index_advisor/hypopg not available (local dev) — skipping';
END $$;
```

---

## 2. Core Tables

| Table              | Purpose                                                                                                                                                                                                                                                                                                                                                                          | Phase | Status  |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ------- |
| `organizations`    | Top-level organizational unit for multi-tenancy (name, slug, timezone, `is_name_custom`, `brand_settings` JSONB). `is_name_custom = false` means the name auto-updates with the owner's `first_name`; `true` means the user manually set it and it is locked. `brand_settings` stores app name, primary color, font family, border radius, and logo path per org.                | P0    | Shipped |
| `profiles`         | Extends `auth.users` — email, first_name, last_name, avatar_url, timezone, theme_preference (light/dark/system, default light), app_role (platform-level: admin/standard), org_role (org-level: owner/admin/member), organization_id, is_active, onboarding_completed_at, deactivated_at, deactivated_by. Auto-created on signup via trigger.                                                                                         | P0    | Shipped |
| `app_settings`     | Global key-value config store (key, value, value_type, description, is_public). No per-org scoping. `value_type` CHECK constraint: 'string'\|'integer'\|'boolean'\|'json'. `is_public` controls anonymous access.                                                                                                                                                                | P0    | Shipped |
| `system_logs`      | Structured server-side debug/error logs. Append-only. `FORCE ROW LEVEL SECURITY` applied.                                                                                                                                                                                                                                                                                        | P0    | Shipped |
| `audit_logs`       | Immutable compliance audit trail. Records user actions on entities with optional before/after JSON snapshots. Admin-only read, SECURITY DEFINER insert via `log_audit_event()`. `FORCE ROW LEVEL SECURITY` applied. **KEEP-forever** (ADR-0122): excluded from the retention purge; the `enforce_append_only` purge bypass (`app.purge_context`) is whitelisted to the 5 purgeable tables only, so `audit_logs` raises `42501` on UPDATE/DELETE even under the GUC. Email-change rows store the full old+new email (`unsafeAuditFullEmail`, ADR-0123; GDPR erasure obligation = DEBT-017).                                                                                                                                                              | P1    | Shipped |
| `analytics_events` | Server-side product analytics events. Secondary to PostHog (DB-queryable fallback when PostHog is opt-out). Currently logs login/signup only. Admin-only read, SECURITY DEFINER insert via `log_analytics_event()`. `FORCE ROW LEVEL SECURITY` applied.                                                                                                                          | P1    | Shipped |
| `integration_logs` | Inbound/outbound third-party API call tracking. Used by `apps/web/lib/email/index.ts` for Resend send observability (success, error, exception with `durationMs`). Admin-only read, SECURITY DEFINER insert via `log_integration_event()`. `FORCE ROW LEVEL SECURITY` applied.                                                                                                   | P1    | Shipped |
| `user_consents`    | Append-only GDPR consent audit log. Records user acceptance of terms/privacy per consent type and version with IP + user-agent. No UPDATE/DELETE. `record_consent()` and `check_user_consent()` RPCs are the only write path. `document_version` capped at 50 chars (`document_version_max_length` constraint). `FORCE ROW LEVEL SECURITY` applied (migration `20260331035653`). **KEEP-forever** (ADR-0122): excluded from the retention purge; raises `42501` on UPDATE/DELETE even under the `app.purge_context` GUC (purge bypass whitelisted to the 5 purgeable tables only). | P1    | Shipped |
| `email_logs`       | Append-only log of all emails sent through the application. Tracks `to_email`, `subject`, `template`, `provider_id`, `status` (sent/delivered/opened/bounced/failed/complained/delivery_delayed), optional `error_message`, and `user_id` (nullable, added in `20260525185828` to support idempotency pre-check). Status is set at insert time and NEVER updated (`enforce_append_only()` trigger). Delivery status is derived from `email_events` via `get_email_delivery_status()`. Admin-only read. Writes via `log_email()` RPC (service_role only, 8 args). Partial unique index `email_logs_welcome_per_user` on `(user_id) WHERE template = 'welcome'` prevents duplicate welcome emails. Migration: `20260329033722` (extended: `20260525185828_welcome_email_idempotency.sql`). | P1    | Shipped |
| `email_events`     | Append-only log of Resend delivery events received via webhook (Track C, optional). One row per event per email. Columns: `id bigserial PK`, `email_log_id uuid FK → email_logs.id`, `svix_id text UNIQUE` (Svix message ID for dedup), `event_type text` (email.delivered/opened/bounced/complained/delivery_delayed/sent), `metadata jsonb` (raw Resend payload), `created_at`. No UPDATE/DELETE (`enforce_append_only()` trigger, migration `20260525194545`). Written by `record_email_event()` RPC. Delivery status derived from this table via `get_email_delivery_status()`. Migration: `20260525194545_email_events.sql`. | P1    | Shipped |
| `notifications`    | In-app notifications per user. `title`, `body`, `type` (info/success/warning/error/system), `is_read`, `read_at`, `metadata jsonb`. Realtime-enabled (`supabase_realtime` publication). Writes via `create_notification()` RPC (service_role) or direct insert from service client. Migration: `20260329034049`.                                                                 | P1    | Shipped |
| `push_tokens`      | Device push tokens per user. Upserted by `register_push_token` RPC on app foreground. Columns: `id uuid`, `user_id`, `token text` (unique per user), `platform` (ios/android CHECK), `device_id text`, `last_seen_at`, `created_at`, `updated_at`. Stale tokens (DeviceNotRegistered) removed by `send-push` edge function. `FORCE ROW LEVEL SECURITY` applied (migration `20260517163000`). Migration: `20260409004028`.                         | P1    | Shipped |
| `legal_pages`      | Admin-editable legal content pages. `slug` (unique, e.g. `terms`, `privacy`), `title`, `content` (HTML text), `is_published` (boolean, default false). Standard audit fields. Admin-only write via `upsert_legal_page()` RPC. Public read (anon + authenticated) via `get_legal_page()` and `get_all_legal_pages()` RPCs. Migration: `20260405*`.                                | P1    | Shipped |
| `user_activity`    | Throttled last-active timestamp per user. `user_id uuid PRIMARY KEY` (FK auth.users ON DELETE CASCADE), `last_active_at timestamptz`. `fillfactor 80`, no secondary index: HOT-update friendly. RLS admin-only read. Updated via `touch_user_activity()` RPC (SECURITY DEFINER) from two coordinated sources: (1) `proxy.ts` middleware on every authenticated, non-public, non-API request (server-side; captures navigations + Server Actions); (2) `ActivityHeartbeat` client component on a 60s timer while tab is visible (captures React Query refetches, modal usage, page dwell time). ON CONFLICT WHERE clause throttles actual writes to one per 1 minute per user. Distinguishes from `push_tokens.last_seen_at` (device-level): `user_activity.last_active_at` is user-session level. Migration: `20260511035408_user_activity_tracking.sql`. Full design: `docs/features/admin/user-activity-tracking.md`. | P1    | Shipped |

### Two-Tier Role System

The schema implements two distinct authorization levels:

**App-level roles** (`profiles.app_role` column):

- `admin` — platform administrator (can manage global settings, view system_logs)
- `standard` — normal user (default for new signups)
- Checked via `is_admin()` helper function

**Org-level roles** (`profiles.org_role` column):

- `owner` — organization owner (full org management)
- `admin` — organization administrator (member management, org settings)
- `member` — standard organization member
- Checked via `is_org_admin(p_org_id)` helper function (returns true for `owner` or `admin` values)

Roles are stored directly on `profiles` (no junction table). This separation allows a user to be a standard app user but still be an owner/admin within their organization.

### Audit Fields

All P0 tables follow the standard audit field pattern:

```sql
created_at timestamptz NOT NULL DEFAULT now(),
created_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
updated_at timestamptz NOT NULL DEFAULT now(),
updated_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
deleted_at timestamptz,
deleted_by uuid        REFERENCES auth.users(id) ON DELETE SET NULL
```

`system_logs` is an exception: it is machine-generated and append-only, so it has only `created_at` (no `updated_at`, no `created_by`).

### FK behavior: ON DELETE SET NULL for user references

Migration `20260517163000` changed 8 FKs from `ON DELETE CASCADE` or `RESTRICT` to `ON DELETE SET NULL`. This preserves compliance-grade records (audit logs, analytics events, consents, notifications) when a user account is deleted. The `user_id` / `created_by` / `updated_by` / `deleted_by` columns become NULL rather than the row disappearing.

Affected FKs:
- `analytics_events.user_id` → `auth.users(id)` ON DELETE SET NULL
- `audit_logs.user_id` → `auth.users(id)` ON DELETE SET NULL
- `notifications.created_by` → `auth.users(id)` ON DELETE SET NULL
- `notifications.updated_by` → `auth.users(id)` ON DELETE SET NULL
- `user_consents.created_by` → `auth.users(id)` ON DELETE SET NULL
- `user_files.created_by` → `auth.users(id)` ON DELETE SET NULL
- `user_files.deleted_by` → `auth.users(id)` ON DELETE SET NULL
- `user_files.updated_by` → `auth.users(id)` ON DELETE SET NULL

---

## 3. Trigger Functions

### Shipped (P0)

| Function                   | Event                        | Tables                                   | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------- | ---------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `set_updated_at()`         | BEFORE UPDATE                | All 3 core tables                        | Sets `updated_at = now()`; explicit `SET search_path = pg_temp, pg_catalog, public`                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `set_audit_user()`         | BEFORE INSERT OR UPDATE      | All 3 core tables                        | Populates `created_by`/`updated_by` from `auth.uid()`; explicit `SET search_path = pg_temp, pg_catalog, public`                                                                                                                                                                                                                                                                                                                                                                                                 |
| `auto_create_profile()`    | AFTER INSERT on `auth.users` | Creates org + profile in one transaction | SECURITY DEFINER. On new signup: (1) creates a personal `organizations` row (`is_name_custom = false`, name = `"{first_name}'s organization"`); (2) inserts `profiles` row linked to the new org with `org_role = 'owner'` set directly. `first_name` sourced from `raw_user_meta_data`, trimmed + capped at 85 chars (leaving room for the "'s organization" suffix). Migration: `20260318151511_org_auto_create.sql`.                                                                                         |
| `protect_profile_fields()` | BEFORE UPDATE on `profiles`  | `profiles`                               | Prevents users from modifying `email`, `app_role`, `org_role`, `organization_id`, `is_active`, `onboarding_completed_at`, `created_at`, `created_by`, `deactivated_at`, `deactivated_by`, `deleted_at`, or `deleted_by` via direct PostgREST UPDATE. Bypassed when `current_setting('app.bypass_trigger', true) = 'true'` (custom GUC, ADR-0034, set by admin SECURITY DEFINER RPCs) or `current_setting('role', true) = 'service_role'`. Guards for `deactivated_at`, `deactivated_by`, `deleted_at`, `deleted_by` were inadvertently dropped in `20260329021412` and restored in `20260330160552`. `SET search_path = ''` hardened in `20260523190000` (fully qualified `pg_catalog.*` refs; eliminates `pg_temp`/`public` shadowing surface; the protect_profile_fields hardening migration). |

**Why `auto_create_profile` is SECURITY DEFINER:** During the Supabase signup flow, `auth.uid()` may not be available in the trigger context. The function sets `created_by` and `updated_by` explicitly to `NEW.id` (the new user's ID) rather than relying on `auth.uid()`.

**Why `set_audit_user` uses COALESCE:** `COALESCE(NEW.created_by, auth.uid())` allows SECURITY DEFINER functions (like `auto_create_profile`) to pre-populate `created_by` before the trigger fires. Without COALESCE, the trigger would always overwrite the explicitly set value with the result of `auth.uid()` — which may be NULL in system contexts.

**`set_audit_user` caches `auth.uid()`:** The function captures `auth.uid()` into a local variable at the start (`v_uid uuid := (SELECT auth.uid())`), then references `v_uid` for both `created_by` and `updated_by`. This avoids two separate `auth.uid()` calls per trigger invocation on INSERT.

**Naming convention:** See `agent-os/standards/database/trigger-naming.md` for trigger naming patterns and taxonomy.

| `broadcast_app_settings_change()` | AFTER UPDATE on `app_settings` | `app_settings` | SECURITY DEFINER, `SET search_path = ''`, REVOKE from all roles. Broadcasts `settings_changed` Realtime event on channel `app-settings-updates` via `realtime.send()`. Consumer: `lib/hooks/use-realtime-app-settings.ts`. Migration: `20260329033458`. **Invariant:** the broadcast payload carries `{event, key, updated_at}` (no value), and `app-settings-updates` is subscribable by all authenticated users. NEVER put sensitive data in an `app_settings` key NAME: key names travel in the broadcast to every authenticated subscriber. Values stay server-side (re-fetched via RLS-gated `get_public_app_settings`). |
| `set_notifications_updated_at` | BEFORE UPDATE on `notifications` | `notifications` | Reuses existing `set_updated_at()`. Migration: `20260329034049`. |
| `set_updated_at` on `push_tokens` | BEFORE UPDATE on `push_tokens` | `push_tokens` | Reuses existing `set_updated_at()`. Migration: `20260409004028`. |
| `set_legal_pages_updated_at` | BEFORE UPDATE on `legal_pages` | `legal_pages` | Reuses existing `set_updated_at()`. Migration: `20260405*`. |
| `broadcast_profile_change()` | AFTER UPDATE on `profiles` | `profiles` | SECURITY DEFINER, `SET search_path = ''`, REVOKE from all roles. Broadcasts `profile_updated` to user-scoped channel `user:{id}:profile`; `private=true` on send (ACL enforced by migration `20260515225949`). Consumer: `packages/hooks/src/use-realtime-profile.ts`. Migration: `20260410014505`. |
| `broadcast_admin_users_change()` | AFTER INSERT OR UPDATE OF app_role, is_active, deactivated_at OR DELETE on `profiles` | `profiles` | SECURITY DEFINER, `SET search_path = ''`, REVOKE from all roles. Broadcasts `user_updated` to `admin-users-updates` channel on admin-relevant changes only; channel restricted to `service_role` publish by `realtime.messages` ACL policy (migration `20260516195038`). Consumer: `apps/web/lib/hooks/use-realtime-admin-users.ts`. Migration: `20260410014541`. |
| `broadcast_audit_log_insert()` | AFTER INSERT on `audit_logs` | `audit_logs` | SECURITY DEFINER, `SET search_path = ''`, REVOKE from all roles. Broadcasts `audit_log_created` to `admin-audit-logs-updates` channel. INSERT-only (append-only table). Channel restricted to `service_role` publish by `realtime.messages` ACL policy (migration `20260516195038`). Consumer: `packages/hooks/src/use-realtime-admin-audit-logs.ts`. Migration: `20260410014612`. |
| `broadcast_legal_pages_change()` | AFTER INSERT OR UPDATE OR DELETE on `legal_pages` | `legal_pages` | SECURITY DEFINER, `SET search_path = ''`, REVOKE from all roles. Broadcasts `legal_page_changed` to `legal-pages-updates` channel. Consumer: `packages/hooks/src/use-legal-pages.ts` (admin, React Query invalidation via `useRealtimeChannel`). Migration: `20260410014641`. Public marketing visitors do NOT subscribe (legal pages are read-once content). |

### Pending (P1)

| Function         | Event                      | Tables                             | Notes                                  |
| ---------------- | -------------------------- | ---------------------------------- | -------------------------------------- |
| `audit_change()` | AFTER INSERT/UPDATE/DELETE | Any table needing compliance audit | Generic trigger capturing old/new JSON |

---

## 4. RPC Functions

All SECURITY DEFINER functions use `SET search_path = ''` (empty) to eliminate ALL implicit schemas; bodies schema-qualify every reference (`public.tabla`, `pg_catalog.now()`, `auth.uid()`). ADR-0101. See `docs/architecture/technical-inventory/db-functions.md` for full signatures.

**Security:** ALL functions MUST have explicit `SET search_path`. SECURITY DEFINER functions: always `SET search_path = ''`. See `agent-os/standards/database/function-security.md`.

**Migration `20260412204401` — search_path hardening (2026-04-12):** 10 SECURITY DEFINER functions were updated from `SET search_path = pg_temp, pg_catalog, public` to the stricter empty form `SET search_path = ''`. Functions hardened: `bulk_insert_notifications`, `delete_stale_push_tokens`, `get_my_notifications`, `get_push_tokens_for_users`, `get_unread_notification_count`, `mark_all_notifications_read`, `mark_notification_read`, `register_push_token`, `get_alert_email`, `get_legal_page`.

**Migration `20260524011120` — universal DEFINER search_path hardening (2026-05-23, ADR-0101):** 44 remaining SECURITY DEFINER functions in `public` were upgraded from `SET search_path TO 'pg_temp', 'pg_catalog', 'public'` to `SET search_path = ''` via `ALTER FUNCTION` (one statement per function, body untouched). Pre-flight audit (`docs/qa/phase-1-definer-audit-2026-05-23.md`) confirmed all targeted bodies already schema-qualify refs. Post-migration: 50/50 public DEFINER functions report `proconfig = search_path=""`. Validated via E2E signup smoke (`auto_create_profile` trigger chain). This closes the `pg_temp` shadowing surface across the entire DEFINER inventory.

### Shipped (P0)

| Function                                                             | Type     | Auth        | Purpose                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------- | -------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_my_profile()`                                                   | STABLE   | INVOKER     | Returns current user profile + `organization_name` (LEFT JOIN organizations) + `app_role`, `org_role`, and `theme_preference` directly from `profiles`; raises `28000` if unauthenticated                                                                                                                                                                                                                     |
| `update_my_profile(...)`                                             | VOLATILE | **DEFINER** | Updates own profile (incl. `theme_preference`); SECURITY DEFINER to write `organizations`; auto-updates org name when `first_name` changes if `is_name_custom = false`; validates URL (https://) + name lengths (2-100 chars) + theme_preference IN (light, dark, system)                                                                                                                                     |
| `update_my_organization_name(p_name)`                                | VOLATILE | **DEFINER** | Sets org name and locks auto-naming (`is_name_custom = true`); validates name 2-100 chars                                                                                                                                                                                                                                                                                                                     |
| `get_app_settings()`                                                 | STABLE   | INVOKER     | Returns global app settings as `TABLE(key text, value jsonb, description text)` — audit fields and `is_public`/`value_type` columns excluded; requires authenticated                                                                                                                                                                                                                                          |
| `get_public_app_settings()`                                          | STABLE   | INVOKER     | Returns public settings (`is_public = true`) as `TABLE(key text, value jsonb, description text)`; granted to anon + authenticated                                                                                                                                                                                                                                                                             |
| `upsert_app_setting(key, value, description, value_type, is_public)` | VOLATILE | **DEFINER** | Inserts or updates a global setting; accepts `p_value_type` and `p_is_public` params; validates key format; ON CONFLICT clears `deleted_at`/`deleted_by` to resurrect soft-deleted settings; app-admin-only via explicit `is_admin()` check                                                                                                                                                                   |
| `get_organization_members(org_id, page, page_size, search)`          | STABLE   | **DEFINER** | Paginated org member list with `org_role` per member; response envelope `{data, total, page, page_size, total_pages}`; SECURITY DEFINER required — cross-org guard: caller's `get_my_organization_id()` must equal `p_org_id` before `is_org_admin()` check; filters out deactivated and deleted profiles; `COUNT(*) OVER()` for single-query totals; `page_size` clamped to 100 max; escapes ILIKE wildcards |
| `update_member_role(p_user_id, p_new_role, p_org_id)`                | VOLATILE | **DEFINER** | Updates `profiles.org_role` for a member within an org; cross-org guard: caller's `get_my_organization_id()` must equal `p_org_id`; owner-only restriction for assigning/changing the `owner` role; last-owner guard prevents orphaning org; self-demotion guard; no-op early return if role unchanged; org-admin-only. Security guards restored in `20260330160552` after being dropped in `20260329021412`. |
| `log_event(level, source, message, context)`                         | VOLATILE | **DEFINER** | Inserts structured log entry bypassing RLS                                                                                                                                                                                                                                                                                                                                                                    |

`log_event` is SECURITY DEFINER because `system_logs` has no INSERT policy — all writes must go through this function. It is granted to `service_role` only — the `authenticated` grant was revoked to prevent arbitrary users from injecting log entries. Input validation: level must be one of `error`/`warn`/`info`/`debug`; source truncated to 255 chars, message to 4 096 chars, context rejected if >64 KB.

**`current_setting('role', true)` gotcha:** Direct psql connections (seeds, migrations) return `'none'` — not `NULL` and not `'postgres'`. The allow-list for `log_event` includes `'none'` so seeds work. When writing role-guard checks, always include `'none'` alongside `'postgres'`, `'service_role'`, and `'supabase_admin'`.

### Consent RPCs (Shipped)

| Function                                                        | Type     | Auth        | Purpose                                                                                                              |
| --------------------------------------------------------------- | -------- | ----------- | -------------------------------------------------------------------------------------------------------------------- |
| `record_consent(consent_type, version, ip_address, user_agent)` | VOLATILE | **DEFINER** | Inserts append-only consent record into `user_consents`; validates non-empty `consent_type`; returns new record uuid |
| `check_user_consent(consent_type, version?)`                    | STABLE   | INVOKER     | Returns boolean — whether current user has consented to the given type/version                                       |

### Admin RPCs (Shipped, Phase 1D)

All use `app.bypass_trigger` custom GUC to bypass `protect_profile_fields()` for `is_active` changes (PG17-compatible pattern, ADR-0034). See `supabase/migrations/20260329014925_admin_rpcs.sql` and `20260329021412_pg17_bypass_trigger_fix.sql`.

| Function                                                                    | Type     | Auth        | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------------------------------------- | -------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `is_last_active_admin(p_user_id)`                                           | VOLATILE | **DEFINER** | Returns true if user is the only active platform admin; uses `FOR UPDATE` lock to prevent TOCTOU race; shared by deactivation RPCs                                                                                                                                                                                                                                                                                                 |
| `deactivate_user(p_user_id)`                                                | VOLATILE | **DEFINER** | Admin deactivates another user; blocks self-deactivation via this route and last-admin removal; sets `app.bypass_trigger = 'true'` (custom GUC, ADR-0034) before writing `profiles.is_active` to bypass `protect_profile_fields`; app-admin-only                                                                                                                                                                                   |
| `reactivate_user(p_user_id)`                                                | VOLATILE | **DEFINER** | Admin reactivates a deactivated user; clears `deactivated_at` and `deactivated_by`; sets `app.bypass_trigger = 'true'` (custom GUC, ADR-0034) before writing `profiles.is_active` to bypass `protect_profile_fields`; app-admin-only                                                                                                                                                                                               |
| `get_admin_users(page, page_size, search, role, status, sort_by, sort_dir)` | STABLE   | **DEFINER** | Paginated user listing for admins; response envelope `{data, total, page, page_size, total_pages}`; each row includes `last_sign_in_at` (LEFT JOIN `auth.users`, native Supabase auth column) and `last_active_at` (LEFT JOIN `user_activity`); supports search by name, email, and UUID + role + status filters + dynamic sort via CASE/WHEN (injection-safe); sortable columns: `created_at`, `first_name`, `last_name`, `email`, `app_role`, `is_active` (NOT `last_active_at` or `last_sign_in_at`: would require an index incompatible with HOT updates); defaults to `created_at DESC`; `page_size` clamped to 100 max; pg_trgm GIN indexes on `profiles(first_name, last_name, email)` |

### Admin Portal RPCs (Shipped, Phase 16)

| Function                                                                                            | Type     | Auth        | Purpose                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------------------------- | -------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_admin_audit_logs(cursor, page_size, search, user_id, action, entity_type, date_from, date_to)` | STABLE   | **DEFINER** | Cursor-paginated audit log listing; response envelope `{data, has_more, next_cursor, total_count}` (flat, no nested pagination object); keyset on `(created_at DESC, id DESC)`; trgm-indexed text search on user name/email, action, entity type/ID, and audit log UUID; filtered COUNT(\*) for total_count; JOINs profiles for display fields; app-admin-only |
| `update_user_app_role(p_user_id, p_new_role)`                                                       | VOLATILE | **DEFINER** | Updates a user's `app_role`; guards self-demotion and last-admin removal; sets `app.bypass_trigger = 'true'` (custom GUC, ADR-0034) to bypass `protect_profile_fields` when writing `profiles.app_role`; app-admin-only                                                                                                                                        |
| `admin_update_user_profile(p_user_id, p_first_name, p_last_name, p_avatar_url, p_clear_avatar)`     | VOLATILE | **DEFINER** | Admin updates another user's profile fields; null args + `p_clear_avatar=false` = keep existing (null semantics); `p_clear_avatar=true` sets avatar_url to NULL; `is_admin()` guard; PG17 `set_config` bypass pattern; returns flat snake_case `{id, first_name, last_name, avatar_url, updated_at}`; app-admin-only                                          |
| `touch_user_activity()`                                                                             | VOLATILE | **DEFINER** | Bumps `user_activity.last_active_at` for the calling user. Self-throttling: ON CONFLICT WHERE clause skips the UPDATE if the row was written less than 1 minute ago. Called fire-and-forget from (1) `proxy.ts` middleware on every authenticated request and (2) `ActivityHeartbeat` client component every 60s while tab is visible. Returns void. No-op if `auth.uid()` is null.                                              |

### Notification RPCs (Shipped, Phase 2A + upgraded Phase 6A)

Phase 6A (migration `20260409004028`) replaced the INVOKER notification RPCs with SECURITY DEFINER versions using `(SELECT auth.uid())` per the `rls_select_auth_uid_wrap` standard. Return types for `mark_notification_read` and `mark_all_notifications_read` changed from `void` to `json` to match the hook contract.

| Function                                       | Type     | Auth        | Purpose                                                                                                                                                                                                        |
| ---------------------------------------------- | -------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_my_notifications(page, page_size)`        | STABLE   | **DEFINER** | Paginated notifications for current user; page_size clamped 1-100; flat envelope `{data, total, page, page_size, total_pages}` (top-level keys, not nested); raises 28000 if unauthenticated                   |
| `mark_notification_read(p_notification_id)`    | VOLATILE | **DEFINER** | Marks single notification as read; owner-bound; idempotent; returns `{data:{id}, error:null}`                                                                                                                  |
| `mark_all_notifications_read()`                | VOLATILE | **DEFINER** | Marks all unread notifications read; returns `{data:{updated:N}, error:null}`                                                                                                                                  |
| `get_unread_notification_count()`              | STABLE   | **DEFINER** | Returns scalar bigint unread count; returns 0 if unauthenticated (safe for badge display)                                                                                                                      |
| `create_notification(p_user_id, p_title, ...)` | VOLATILE | **DEFINER** | Creates a notification; service_role only (authenticated + anon grants revoked)                                                                                                                                |
| `register_push_token(p_token, p_platform, p_device_id?)` | VOLATILE | **DEFINER** | Upserts device token for calling user; ON CONFLICT (user_id, token) updates platform/device_id/last_seen_at; validates platform in (ios, android); token length cap 512; prunes to 10 most recent per user; returns `{data:{id}, error:null}` |
| `bulk_insert_notifications(p_rows jsonb)`                | VOLATILE | **DEFINER** | Batch insert notifications; service_role only; returns `{data:[{id, user_id}], error:null}`. Internal: called by send-push Edge Function.                                                               |
| `get_push_tokens_for_users(p_user_ids uuid[])`           | STABLE   | **DEFINER** | Fetch push tokens for given user IDs; service_role only; returns `{data:[{user_id, token, platform}], error:null}`. Internal: called by send-push Edge Function.                                        |
| `delete_stale_push_tokens(p_pairs jsonb)`                | VOLATILE | **DEFINER** | Delete stale push tokens by (user_id, token) pairs; service_role only; returns deleted count. Internal: called by send-push Edge Function.                                                              |

### Email Logging RPCs (Shipped, Phase 2A + email-activation)

| Function | Type | Auth | Purpose |
|----------|------|------|---------|
| `log_email(p_to_email, p_subject, p_template, p_provider_id, p_status, p_error_message, p_metadata, p_user_id)` | VOLATILE | **DEFINER** | Inserts append-only record into `email_logs`; service_role only; 8 args (p_user_id added in `20260525185828` for idempotency); validates status via table CHECK |
| `has_welcome_email(p_user_id)` | STABLE | **DEFINER** | Returns true if a welcome email row exists for the user; service_role only; used as pre-check in welcome email Route Handler |
| `record_email_event(p_email_id, p_svix_id, p_event_type, p_metadata)` | VOLATILE | **DEFINER** | Appends one Resend delivery event to `email_events`; deduplicates via `svix_id` unique constraint; service_role only |
| `get_email_delivery_status(p_email_id)` | STABLE | **DEFINER** | Derives current delivery status from `email_events` by precedence (`complained > bounced > opened > delivered > delivery_delayed > sent`); returns NULL if no events yet; never mutates `email_logs` |

### Brand Settings RPCs (Shipped, Phase 19)

| Function                                  | Type     | Auth        | Purpose                                                                                                                 |
| ----------------------------------------- | -------- | ----------- | ----------------------------------------------------------------------------------------------------------------------- |
| `update_brand_settings(p_brand_settings)` | VOLATILE | **DEFINER** | Updates `organizations.brand_settings` JSONB for the caller's org; admin-only check inside function                     |
| `get_my_brand_settings()`                 | STABLE   | **DEFINER** | Returns `brand_settings` JSONB for the caller's organization; joins profiles to organizations to resolve org membership |

### Legal Pages RPCs (Shipped, Phase 20)

| Function                                                        | Type     | Auth        | Purpose                                                                                |
| --------------------------------------------------------------- | -------- | ----------- | -------------------------------------------------------------------------------------- |
| `get_legal_page(p_slug)`                                        | STABLE   | INVOKER     | Returns a single published legal page by slug; granted to anon + authenticated       |
| `get_all_legal_pages()`                                         | STABLE   | **DEFINER** | Admin-only; returns all non-deleted rows as JSON array with `updated_by_name` (profiles: full name or email). Migration: `20260412120000`. |
| `upsert_legal_page(p_slug, p_title, p_content_html, p_is_published, p_expected_updated_at?, p_actor_id?)` | VOLATILE | **DEFINER** | Admin-only upsert; returns row JSON including `updated_at` + `updated_by_name`. Optimistic concurrency via `p_expected_updated_at` (40001 on conflict). **service_role only**: REVOKEd from anon + authenticated (Wave 3F, restored in `20260531011802`); sole caller is the `upsertLegalPageAction` server action, which sanitizes HTML before invoking (a direct authenticated call would bypass the only XSS gate). |

### Pending (P1)

| Function                            | Purpose                                                       |
| ----------------------------------- | ------------------------------------------------------------- |
| `track_event(event_type, metadata)` | Inserts into `system_events`, capturing `auth.uid()` as actor |

---

## 5. RLS Architecture

### Helper functions

All three helpers are `STABLE SECURITY DEFINER` with restricted `search_path` for query-planner caching and injection prevention.

| Function                   | Returns   | Purpose                                                                                                                                                                             |
| -------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_my_organization_id()` | `uuid`    | Reads `profiles.organization_id` for the current user — used in RLS policies for org isolation                                                                                      |
| `is_admin()`               | `boolean` | Checks if current user has app-level admin role (`profiles.app_role = 'admin'`) — used for admin-only policies on global tables (app_settings, system_logs)                         |
| `is_org_admin(p_org_id)`   | `boolean` | Checks if current user has `admin` or `owner` org-level role in the given organization (reads `profiles.org_role` directly — no join required) — used for org-scoped admin policies |

### FORCE ROW LEVEL SECURITY

All 3 core tables have `FORCE ROW LEVEL SECURITY` applied. This ensures the table owner (`postgres`) also obeys RLS policies — without it, direct `postgres`-role connections (migrations, seeds, psql) bypass RLS silently.

```sql
ALTER TABLE public.profiles      FORCE ROW LEVEL SECURITY;
ALTER TABLE public.organizations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings  FORCE ROW LEVEL SECURITY;
```

`system_logs` had this applied in round 6 (it has no INSERT policy — all writes go through `log_event()` RPC).

### Organization isolation pattern

Every SELECT policy on tables with `organization_id` filters by `get_my_organization_id()`:

```sql
USING (organization_id = (SELECT public.get_my_organization_id()) AND deleted_at IS NULL)
```

### INSERT/UPDATE parity rule

Business logic in an INSERT policy must also appear in the corresponding UPDATE policy. Without this, a user could create a record with restricted values and then UPDATE to bypass the restriction. See CLAUDE.md "RLS INSERT/UPDATE parity" rule.

### RLS policy summary

| Table           | SELECT                                                                                                                                          | INSERT                               | UPDATE                         | DELETE             |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------ | ------------------ |
| `profiles`      | Own profile OR same-org members (org must be non-NULL)                                                                                          | None (trigger-created)               | Own profile only (non-deleted) | None (soft delete) |
| `organizations` | Own org only                                                                                                                                    | None (future feature)                | Org admins only                | None (soft delete) |
| `app_settings`  | Two policies: `app_settings_select_public` (anon+authenticated, `is_public=true`) and `app_settings_select_admin` (authenticated, `is_admin()`) | App admin only                       | App admin only                 | None (soft delete) |
| `system_logs`   | App admin only                                                                                                                                  | None (via `log_event()` RPC)         | None                           | None               |
| `legal_pages`   | Anon + authenticated (public read)                                                                                                              | None (via `upsert_legal_page()` RPC) | None (via RPC)                 | None               |
| `push_tokens`   | Own tokens only (`user_id = (SELECT auth.uid())`)                                                                                               | Own only (INSERT/UPDATE parity)      | Own only (INSERT/UPDATE parity) | Own only          |
| `notifications` | Own notifications only                                                                                                                          | None (service_role via edge function) | Own only (field restriction enforced by RPCs) | None |
| `realtime.messages` | Two SELECT policies for subscriber ACL: `Admin realtime topics` (4 admin topics + `is_admin()`) and `Profile topic owner only` (`user:{uid}:profile`). Re-emitted in migration `20260522181729_post_squash_security_hardening.sql` because `pg_dump` does not export policies outside `public` schema (lost in the 2026-05-19 squash). | Two policies: `realtime_broadcast_private` (requires `private = true` on all messages, migration `20260515225949`) and `realtime_admin_topics_service_role_only` (`admin-%` topic pattern restricted to `service_role` only, migration `20260516195038`) | N/A | N/A |

### Soft delete in SELECT policies

All SELECT policies include `AND deleted_at IS NULL`. There are no DELETE policies on `organizations`, `profiles`, or `app_settings` — deletion is done by setting `deleted_at` via UPDATE.

### `SELECT auth.uid()` wrap in RLS policies

Migration `20260404044911_rls_select_auth_uid_wrap.sql` wraps bare `auth.uid()` calls in `(SELECT auth.uid())` across 7 RLS policies. This is a PostgreSQL query-planner optimization: the subquery form is treated as a correlated subquery with a one-time evaluation per statement instead of one evaluation per row.

**Policies updated:** SELECT on `profiles`, `organizations`, `system_logs`; INSERT, UPDATE, DELETE on storage `avatars` bucket. The pattern:

```sql
-- Before (per-row evaluation)
USING (user_id = auth.uid())

-- After (one-time evaluation per statement)
USING (user_id = (SELECT auth.uid()))
```

This optimization is safe because `auth.uid()` returns the same value throughout a single statement. See `agent-os/standards/supabase/rls-performance.md` for the cross-project standard.

### ADR reference

The multi-tenant-in-P0 decision is documented in `docs/decisions/0003-multi-tenant-in-phase-one.md`.

### Data API grants (aligned with Supabase's new default)

Migration `20260607120000_data_api_grant_alignment.sql` (ADR-0128) matches Supabase's new
default: `public` objects are NOT auto-exposed to the Data API. The `FOR ROLE postgres`
default privileges in `public` grant nothing to `anon`/`authenticated`/`service_role`, so
every new table/function needs an explicit GRANT (missing grant = `42501`).

Current table ACLs:
- **anon:** `SELECT` only on `app_settings` and `legal_pages` (the two tables with an
  anon-facing policy); no grant on any other table.
- **authenticated:** CRUD on user-data tables (`profiles`, `organizations`, `notifications`,
  `push_tokens`, `user_files`, `user_consents`, `app_settings`, `legal_pages`); `SELECT` only
  on read-only / append-only tables (`user_activity` + the log tables).
- **service_role:** tuned per-table by the logging-hardening migrations (broader DML floor on
  log tables for the retention purge); not altered by the alignment migration.

New tables/functions: grant explicitly (see `agent-os/standards/database/migration-safety.md`
"New Object Grants" + the path-scoped rule `.claude/rules/data-api-grant-alignment.md`). RLS
remains mandatory and independent: grant without RLS exposes all rows; RLS without grant = `42501`.

---

## 6. Logging Architecture

Three-table pattern for different logging concerns:

| Table           | Purpose                                        | Retention | Status       | Schema notes                                                                            |
| --------------- | ---------------------------------------------- | --------- | ------------ | --------------------------------------------------------------------------------------- |
| `system_logs`   | Server-side debugging (errors, warnings, info) | 90 days   | Shipped (P0) | `bigint` identity PK, `level` CHECK, `source`, `message`, `context jsonb`, `created_at` |
| `system_events` | Analytics-grade immutable event log            | 1 year    | Pending (P1) | See schema below                                                                        |
| `audit_log`     | Compliance-grade change log with old/new data  | 3 years   | Pending (P1) | See schema below                                                                        |

### P1 pending schemas

**`system_events`:**

```sql
CREATE TABLE public.system_events (
  id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_type text        NOT NULL,
  actor_id   uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata   jsonb       NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Indexes: event_type, actor_id
-- Immutable: no UPDATE/DELETE policies
-- Retention: 1 year (purge via scheduled job)
```

**`audit_log`:**

```sql
CREATE TABLE public.audit_log (
  id         bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  table_name text        NOT NULL,
  record_id  uuid        NOT NULL,
  action     text        NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  old_data   jsonb,
  new_data   jsonb,
  actor_id   uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Indexes: (table_name, record_id), actor_id
-- Immutable: no UPDATE/DELETE policies
-- Retention: 3 years
```

See `agent-os/standards/database/event-logging.md` for the full standard.

### Phase 16 Index (audit_logs cursor pagination)

```sql
-- Migration: 20260330062549_audit_logs_cursor_index.sql
CREATE INDEX IF NOT EXISTS audit_logs_cursor_idx
  ON public.audit_logs (created_at DESC, id DESC);
```

Supports keyset pagination in `get_admin_audit_logs`. Avoids full-table scans for large audit log volumes.

---

## 7. Best Practices

Lessons from production and from this implementation:

**`search_path` on all functions** — SECURITY DEFINER: always `SET search_path = ''` (empty) and schema-qualify every body reference (ADR-0101). SECURITY INVOKER: `SET search_path = pg_catalog, public` is acceptable. Never omit the directive: a missing `search_path` is exploitable via shadowing schema.

**Silent RLS detection** — RLS silently returns 0 rows instead of an error when a policy blocks access. Test by running queries as a non-admin user and verifying the row count, not just the absence of errors.

**DROP policy before DROP function** — if a function is used inside a policy's USING/WITH CHECK clause, you must drop the policy first. Dropping the function while the policy references it will fail.

**SECURITY DEFINER rules:**

- Always set `search_path` explicitly — SECURITY DEFINER functions inherit the caller's schema, making them vulnerable to injection.
- Add an explicit authorization check at the top of the function body (e.g., `IF NOT public.is_admin() THEN RAISE ...`). Don't rely on RLS to enforce auth inside SECURITY DEFINER — it's bypassed.

**Audit field exceptions** — `system_logs` intentionally omits `updated_at`, `updated_by`, `deleted_at`, and `deleted_by`. It is append-only and machine-generated. Document exceptions explicitly to avoid confusion when onboarding.

**Guarded extensions pattern** — wrap any extension unavailable in Docker in a `DO $$ BEGIN ... EXCEPTION WHEN OTHERS THEN RAISE NOTICE` block. Required for `index_advisor` and `hypopg`.

**DROP before CREATE OR REPLACE when return type changes** — `CREATE OR REPLACE FUNCTION` cannot change a function's return type. If a return type changes, drop the function first (and any dependent policies).

**Primary key strategy** — Default: `uuid PRIMARY KEY DEFAULT gen_random_uuid()`. Exception: `bigint GENERATED ALWAYS AS IDENTITY` only for tables meeting ALL of:

- Never exposed via API
- No FK references to them
- High-volume append-only writes

Currently `system_logs` is the only bigint table. Pending P1 tables (`system_events`, `audit_log`) also use bigint. Shipped P1 logging tables use UUID (predate this convention, no migration needed). Full standard: `agent-os/standards/database/primary-key-strategy.md`.

---

## 8. Performance Patterns

Strategies implemented and benchmarked in this project on 1M audit_logs + 10K profiles. All timings verified via `EXPLAIN ANALYZE` on local Supabase (PG17).

### Count strategies by pagination type

| Pagination                             | Strategy                          | When                            | Performance                    |
| -------------------------------------- | --------------------------------- | ------------------------------- | ------------------------------ |
| Offset (page numbers)                  | `COUNT(*) OVER()` window function | Always (single query)           | No extra scan                  |
| Cursor first page (no filters)         | `pg_class.reltuples`              | `p_cursor IS NULL` + no filters | Instant (catalog lookup)       |
| Cursor first page (filters, no search) | Simple `COUNT(*)`                 | Scalar filters only             | Fast (btree indexes)           |
| Cursor first page (search active)      | UNION split `COUNT(*)`            | ILIKE search across 2+ tables   | ~210ms on 1M rows (GIN active) |
| Cursor subsequent pages                | Skip count, return `NULL`         | `p_cursor IS NOT NULL`          | Zero cost                      |
| Existence check                        | `LIMIT 1`                         | Need yes/no, not count          | Stops at first row             |

**Implementation:**

- `get_admin_users` uses `COUNT(*) OVER()` (offset pagination, single query).
- `get_admin_audit_logs` uses the "count once, cache in frontend" pattern with 3 count cases:
  1. **No filters:** `pg_class.reltuples` (instant).
  2. **Filters, no search:** simple `COUNT(*)` without JOIN (fast with btree indexes).
  3. **Search active:** UNION split COUNT separating audit_logs GIN conditions from profiles GIN conditions. This allows the planner to use GIN BitmapOr on each table independently (~210ms on 1M rows vs ~2085ms with a single OR across JOIN).
- Frontend caches totalCount from the first page in `useState`, resets on filter change. Subsequent cursor pages return `total_count: null`.
- `pg_class.reltuples` is accurate after `ANALYZE` (runs automatically via autovacuum). Returns `-1` on tables never ANALYZEd (fresh `db reset` + seed); `get_admin_audit_logs` falls back to `COUNT(*)` in that case. After bulk inserts in dev, run `ANALYZE public.audit_logs;` manually if needed.

Standard: `agent-os/standards/database/count-strategies.md`.

### pg_trgm GIN indexes

6 GIN trigram indexes enable fast `ILIKE '%search%'` queries. 3 on profiles use functional `immutable_unaccent(column)` for accent-insensitive search ("martinez" finds "Martínez"). 3 on audit_logs use raw-column indexes (controlled values that never contain accents):

| Table        | Indexed columns                      | Index expression                                       |
| ------------ | ------------------------------------ | ------------------------------------------------------ |
| `profiles`   | `first_name`, `last_name`, `email`   | `immutable_unaccent(column) gin_trgm_ops` (functional) |
| `audit_logs` | `action`, `entity_type`, `entity_id` | `column gin_trgm_ops` (raw, controlled values)         |

- Requires search strings of 3+ characters for trigram matching to be effective (enforced by `minLength={3}` on frontend `SearchInput`).
- Without these indexes, `ILIKE` on 1M+ rows takes 4+ seconds. With them, filtered searches complete in under 500ms.
- `get_admin_users` wraps all 3 profiles ILIKE columns with `immutable_unaccent()`. `get_admin_audit_logs` wraps profiles columns (in JOIN subquery) but uses bare ILIKE for audit_logs columns. Both pre-compute `v_unaccent_search` once per call.
- Standard: `agent-os/standards/database/accent-insensitive-search.md`.

### Cursor pagination index

```sql
CREATE INDEX idx_audit_logs_cursor ON audit_logs (created_at DESC, id DESC);
```

Compound index matching the `ORDER BY` clause enables keyset pagination at constant time, regardless of depth. Without it, the database would full-scan at every page.

### UUID search optimization

`al.id::text ILIKE '%search%'` in an OR with other ILIKE conditions kills ALL GIN indexes in that OR, forcing a Parallel Seq Scan on the entire table. Fix: detect UUID-shaped input via regex and use exact equality (`al.id = p_search::uuid`). Text searches like "jones" skip the `al.id` condition entirely.

### UNION split for multi-table search

When ILIKE conditions span two joined tables in an OR, the planner cannot use GIN indexes on either table. Fix: split into two queries with UNION, each targeting one table's GIN indexes. Deduplicates via UNION (not UNION ALL). Benchmark: 2085ms (single OR) vs 210ms (UNION split) on 1M audit_logs + 10K profiles.

### Query anti-patterns to avoid

| Anti-pattern                                      | Problem                              | Fix                                         |
| ------------------------------------------------- | ------------------------------------ | ------------------------------------------- |
| Unconditional `COUNT(*)` on every cursor page     | Redundant full scans                 | Count on first page only, cache in frontend |
| `COUNT(*)` for existence checks                   | Full scan when you only need yes/no  | `SELECT ... LIMIT 1`                        |
| `ILIKE` without pg_trgm index on tables >10K rows | Sequential scan                      | Add `gin_trgm_ops` index                    |
| `uuid::text ILIKE` in OR conditions               | Kills all GIN indexes in the OR      | UUID detection + exact equality             |
| Multi-table ILIKE OR via JOIN                     | Planner abandons GIN for both tables | UNION split by table                        |
| `SELECT *` in list RPCs                           | Over-fetching, payload bloat         | Name explicit columns                       |

### Performance benchmarks (1M audit_logs + 10K profiles)

Tested and verified with seed data. All times measured via `EXPLAIN ANALYZE`.

| Operation                       | Before  | After            | Speedup    |
| ------------------------------- | ------- | ---------------- | ---------- |
| COUNT filtered search ("jones") | ~2085ms | ~210ms           | **10x**    |
| COUNT no filters                | ~2085ms | <1ms (reltuples) | **2000x+** |
| COUNT cursor pages (Next/Prev)  | ~2085ms | 0ms (skipped)    | **inf**    |
| Data fetch first page (search)  | ~500ms  | ~17ms            | **29x**    |
| Data fetch cursor pages         | ~500ms  | ~17ms (no COUNT) | **29x**    |

Full standards: `agent-os/standards/database/query-anti-patterns.md`, `agent-os/standards/database/count-strategies.md`.

---

## 9. Auth Configuration (Non-Default Settings)

These settings differ from Supabase defaults and must be applied to every new project forked from this pareto.

### Email Confirmation — Enabled (iter-5)

Supabase requires email confirmation by default. Pareto now ships with email confirmations enabled to prevent email enumeration attacks and align with production-ready security defaults.

| Setting                  | Supabase default | Pareto (iter-5)   |
| ------------------------ | ---------------- | ----------- |
| `enable_confirmations`   | `true`           | **`true`** |
| `max_frequency`          | `"1s"`           | **`"60s"`** |
| `double_confirm_changes` | `true`           | `true` (default) |

- `config.toml` ships with `[auth.email] enable_confirmations = true` and `max_frequency = "60s"`. Applies to local dev automatically.
- **`max_frequency = "60s"`** prevents OTP flooding — Supabase's default of `"1s"` allows unrestricted email sending per user per second.
- **Production:** Email confirmations are enabled by default on hosted Supabase. The `config.toml` values apply to local dev; verify Dashboard → Authentication → Settings → Email Auth matches.
- **Signup flow:** Users are directed to `/sign-up-success` and must verify their email before they can log in.

### Password Requirements

| Setting        | Supabase default | Pareto                                                         |
| -------------- | ---------------- | ----------------------------------------------------------------- |
| Minimum length | 6 chars          | **8 chars**                                                       |
| Complexity     | None             | **Lowercase + uppercase + digits** (`lower_upper_letters_digits`) |

- `config.toml` ships with `minimum_password_length = 8` and `password_requirements = "lower_upper_letters_digits"`.
- Frontend validation mirrors these rules in `components/sign-up-form.tsx` and `components/update-password-form.tsx`.
- **Production:** Also set via Dashboard → Authentication → Settings → Password, or Management API.

### Social OAuth (Google, GitHub, etc.)

Not enabled in the base template. Google OAuth was removed in ADR-0027 to keep the base minimal. Install as a feature module when your fork needs social login.

See `features/social-auth/README.md` for the manual install guide (or `npx shadcn@latest add https://supabase.com/ui/r/social-auth.json` for the Supabase UI block).

### Session Lifetime (iter-5)

Pareto ships with explicit session lifetime constraints to align with security best practices. Supabase defaults leave sessions unlimited, which is too permissive for most production applications.

| Setting              | Supabase default | Pareto (iter-5) |
| -------------------- | ---------------- | --------------- |
| `timebox`            | unlimited        | **`"24h"`**     |
| `inactivity_timeout` | unlimited        | **`"8h"`**      |

- `config.toml` ships with `[auth.sessions] timebox = "24h"` and `inactivity_timeout = "8h"`.
- **`timebox`**: maximum lifetime of any session regardless of activity. After 24h, users must re-authenticate.
- **`inactivity_timeout`**: session expires if the user has not made an authenticated request within 8h.
- **Production:** Apply via Dashboard → Authentication → Settings → Sessions or Management API. These are applied automatically on local dev via `config.toml`.

### Custom Access Token Hook — `app_role` JWT claim (ADR-0129)

`public.custom_access_token_hook(event jsonb)` injects `app_role` into every JWT at token
issuance, so the proxy can role-gate `/admin` at the edge with zero DB and all login paths
resolve the role instantly. Migration: `supabase/migrations/20260607130000_custom_access_token_hook.sql`.

| Property | Value |
| -------- | ----- |
| Runs as | `supabase_auth_admin` (invoked by GoTrue, never client-callable) |
| Volatility | STABLE, plain (NOT SECURITY DEFINER: official Supabase pattern, explicit GRANTs) |
| Failure mode | **Fails open**: `EXCEPTION WHEN OTHERS` returns the event untouched, so token issuance never breaks |
| Grants | `GRANT EXECUTE` + `GRANT SELECT ON profiles` to `supabase_auth_admin`; `REVOKE` from authenticated/anon/PUBLIC |
| RLS | `profiles_select_auth_admin` policy (SELECT, `supabase_auth_admin` only) — required because `profiles` has FORCE RLS and the auth admin is not BYPASSRLS |

Two inviolable contracts (breaking either is a security incident):

1. The claim is named exactly `app_role`, NEVER `role` (`role` is the reserved Postgres-role claim; overwriting it breaks all RLS).
2. The function returns the FULL event object, never a bare `{app_role}` (dropping base claims invalidates the token).

The claim is an **optimization, never a hard dependency** (ADR-0129): absent/stale claim degrades
to the server-side `requireRole` + RLS floor and the `resolveRedirectByRole` DB round-trip.
One deliberate exception: the proxy edge-gate is fail-safe (absent claim = non-admin), so with the
hook disabled it bounces real admins off `/admin` — admin access REQUIRES the hook to be enabled
in that environment (the `smoke_app_role_claim` check exists to catch exactly this).
Consumers: `apps/web/lib/supabase/proxy.ts` (edge-gate) and `apps/web/lib/auth/resolve-destination.ts` (redirect).

- **Local:** enabled via `[auth.hook.custom_access_token]` in `config.toml`. GoTrue loads the hook env only on `supabase start` (`db reset` / `docker restart` do NOT reload it: run `supabase stop && supabase start` after changes).
- **Production:** MUST be enabled manually in Dashboard > Authentication > Hooks (`config.toml` covers local only). See `docs/fork-guide.md` ("`app_role` JWT claim").
- **Verify:** `bash .claude/skills/setup-providers/scripts/smoke.sh smoke_app_role_claim` (fails loudly when the claim is missing).

### Leaked Password Protection (HaveIBeenPwned)

- **Not enabled by default** — requires Supabase Pro plan.
- Enable in Dashboard → Authentication → Settings → Passwords → "Prevent use of leaked passwords".
- When enabled, Supabase checks new passwords against the HIBP database and rejects known-compromised ones.
- Frontend error handling for this is not yet implemented — add `isLeakedPasswordError()` helper when enabling (see medprosshare `src/utils/auth-errors.ts` for reference).

---

## 10. Storage Architecture

Supabase Storage provides S3-compatible file storage managed via `storage.buckets` and `storage.objects` system tables. Pareto ships with two buckets: `avatars` (private, authenticated read) and `app-assets` (public, admin-write). All storage patterns (bucket strategy, signed URLs, resumable uploads, RLS) are documented in `agent-os/standards/supabase/storage-and-images.md`. Storage RLS follows the same INSERT/UPDATE parity rule as core tables (Section 5).

### 9.1 Avatars Bucket

Migrations: `supabase/migrations/20260316045508_avatar_storage.sql`, `supabase/migrations/20260329014601_storage_architecture.sql`, `supabase/migrations/20260510214510_admin_update_user_profile_and_avatar_storage_rls.sql`, `supabase/migrations/20260511043402_create_avatars_bucket.sql`, `supabase/migrations/20260511044515_avatars_bucket_public.sql`, `supabase/migrations/20260608010633_restore_admin_avatar_storage_rls.sql` (restores the `OR public.is_admin()` write clause dropped by the regression in `20260531011802` Section C)

| Setting            | Value                                                             |
| ------------------ | ----------------------------------------------------------------- |
| Bucket name        | `avatars`                                                         |
| Access             | Public (any URL holder can read; RLS still controls writes)       |
| Max file size      | 5 MB                                                              |
| Allowed MIME types | `image/jpeg`, `image/png`, `image/webp`, `image/gif`              |

Public bucket per ADR-0087: avatars are intentionally shareable, public-read eliminates the signed-URL roundtrip in every consumer. RLS continues to enforce who can write.

#### File path pattern

`{user_id}/avatar.webp` — one file per user, always named `avatar.webp`. Upserted on upload (no versioning needed). Cache-busting is handled client-side via a `?t={timestamp}` query string appended in the uploader (see `apps/web/components/admin/avatar-uploader.tsx`).

#### RLS Policies

| Policy                                 | Operation | Target          | Rule                                                                                |
| -------------------------------------- | --------- | --------------- | ----------------------------------------------------------------------------------- |
| `Authenticated users can view avatars` | SELECT    | `authenticated` | All authenticated users can read                                                    |
| `User or admin can upload avatar`      | INSERT    | `authenticated` | `storage.foldername(name)[1] = auth.uid()::text OR public.is_admin()`               |
| `User or admin can update avatar`      | UPDATE    | `authenticated` | `storage.foldername(name)[1] = auth.uid()::text OR public.is_admin()`               |
| `User or admin can delete avatar`      | DELETE    | `authenticated` | `storage.foldername(name)[1] = auth.uid()::text OR public.is_admin()`               |

Admin override added in migration `20260510214510`: admins can manage any user's avatar via the admin edit-user flow.

**`removeAvatar` is a no-op by design:** The file is never deleted from storage. Only `avatar_url` is cleared via `update_my_profile()` RPC. This prevents accidental data loss and avoids re-upload on accidental removal.

#### URL composition (ADR-0087)

DB column `profiles.avatar_url` stores the **path** (`{userId}/avatar.webp`), not a URL. Hook mappers (`useProfile`, `useAdminUsers`, `useAdminAuditLogs`) convert path -> public URL via `getPublicStorageUrl(client, "avatars", path)` from `@repo/db/storage`. UI consumers receive a ready-to-render `avatarUrl: string | null`. Standard: `agent-os/standards/supabase/storage-url-composition.md`.

#### Client utilities

- `lib/storage/avatars.ts` (client): `uploadAvatar()`, `getPublicAvatarUrl()`
- `lib/storage/constants.ts`: shared `AVATARS_BUCKET`
- `@repo/db/storage`: shared `getPublicStorageUrl(client, bucket, path)` helper used by hook mappers

### 9.2 App Assets Bucket

Migration: `supabase/migrations/20260329014601_storage_architecture.sql`

| Setting            | Value                                                                    |
| ------------------ | ------------------------------------------------------------------------ |
| Bucket name        | `app-assets`                                                             |
| Access             | Public (CDN-served, no auth needed)                                      |
| Max file size      | 5 MB                                                                     |
| Allowed MIME types | `image/jpeg`, `image/png`, `image/webp`, `image/svg+xml`, `image/x-icon` |

#### RLS Policies

| Policy              | Operation | Target          | Rule                           |
| ------------------- | --------- | --------------- | ------------------------------ |
| `app_assets_select` | SELECT    | anyone          | Public bucket — no restriction |
| `app_assets_insert` | INSERT    | `authenticated` | `app_role = 'admin'`           |
| `app_assets_update` | UPDATE    | `authenticated` | `app_role = 'admin'`           |
| `app_assets_delete` | DELETE    | `authenticated` | `app_role = 'admin'`           |

**Purpose:** Branding assets (logos, OG images, favicons) that can be managed from the admin portal without a redeploy.

### 9.3 Future Buckets

Bucket naming follows entity-based convention (name describes content, not access level). Access is configured via `public` flag and RLS policies.

| Bucket             | Purpose                                    | Access  | Trigger Feature           | Phase | Status  |
| ------------------ | ------------------------------------------ | ------- | ------------------------- | ----- | ------- |
| `avatars`          | User profile photos                        | Public  | Account page              | P0    | Shipped |
| `app-assets`       | App branding (logos, favicons, OG)         | Public  | Admin portal              | P0    | Shipped |
| `org-assets`       | Organization branding (logos, email logos) | Public  | Multi-tenant + Onboarding | P2    | Planned |
| `documents`        | User file uploads (PDFs, images)           | Private | File uploads             | P1    | Planned |
| `temp`             | Temporary upload staging (auto-cleaned)    | Private | File uploads             | P1    | Planned |
| `exports`          | Data export files (CSV, PDF)               | Private | Data export              | P2    | Planned |
| `chat-attachments` | Chat message files                         | Private | Chat                     | P3    | Planned |

### 9.4 Upload Edge Functions

Storage upload, confirm, and delete operations run as Deno Edge Functions, not Server Actions (ADR-0090, supersedes ADR-0064 Decision 2). Cross-platform: same EF serves web (`@repo/storage` package) and mobile (`@repo/storage` consumed via Expo).

| Edge Function | Purpose | Rate Limit |
| --- | --- | --- |
| `storage-create-upload-url` | Validate + signed URL + `create_user_file` RPC | 20 req/min per user |
| `storage-confirm-file` | Link file to entity via `confirm_user_file` RPC | 20 req/min per user |
| `storage-delete-file` | Soft delete via `soft_delete_user_file` RPC + Storage cleanup | 20 req/min per user |

All three authenticate via Bearer JWT + `supabase.auth.getUser()`, follow the `_examples/business-logic/index.ts` pattern, and use `_shared/rate-limit.ts` with key `storage:{user.id}`. Client invocation goes through `supabase.functions.invoke()` which auto-attaches the session token.

For implementation patterns (signed URLs, resumable uploads, image transforms), see `agent-os/standards/supabase/storage-and-images.md`. For the cross-platform upload module, see `docs/architecture/technical-inventory/utilities.md` (`packages/storage/`).

---

## 11. Setup Checklist

Steps to get a project forked from this pareto running end-to-end:

1. Fork or clone the repo
2. Install dependencies: `pnpm install`
3. Link or start Supabase:
   - Local: `pnpm supabase:start` (Docker required)
   - Hosted: `supabase link --project-ref <ref>`
4. Env files: copy `apps/web/.env.example` to **`apps/web/.env.local`** and fill URL + keys from `pnpm supabase:status`. For Expo, copy `apps/mobile/.env.example` to **`apps/mobile/.env.local`** with the same URL and anon (publishable) key (`EXPO_PUBLIC_*`).
5. Reset DB with migrations + seed: `pnpm supabase:reset`
6. Test users are auto-seeded (3 users): `admin@example.com` / `Password123!` (app_role: admin, org_role: owner, Northwind), `owner@example.com` / `Password123!` (app_role: standard, org_role: owner, Acme), `member@example.com` / `Password123!` (app_role: standard, org_role: member, Northwind). Seed also inserts ~1000 `audit_logs` rows (`entity_id` prefix `seed-audit-bulk-`) for local admin audit log pagination and filter QA.
7. Generate TypeScript types: `pnpm supabase:gen:types` (writes `packages/types/src/database.types.ts`)
8. Configure auth URLs in Supabase dashboard: Site URL + Redirect URLs for your env
9. _(Optional)_ Configure PostHog: add `NEXT_PUBLIC_POSTHOG_KEY` and `NEXT_PUBLIC_POSTHOG_HOST` to **`apps/web/.env.local`**. Not required to run the app; DB logging works without it. See [ADR-0022](../decisions/0022-posthog-optional-db-logging-default.md).
10. Start dev server: `pnpm dev`

---

## 12. Environment Strategy

| Environment | Supabase                  | Purpose                                              | Reset safe?                                          |
| ----------- | ------------------------- | ---------------------------------------------------- | ---------------------------------------------------- |
| Local       | Docker (`supabase start`) | Development, migration authoring, local testing      | Yes — `supabase db reset` destroys and recreates     |
| Preview     | Hosted (staging project)  | Integration testing, client demos, CI branch deploys | Caution — real hosted instance, coordinate with team |
| Production  | Hosted (prod project)     | Live traffic                                         | Never reset — run additive migrations only           |

**Local workflow:** Author migrations as `.sql` files in `supabase/migrations/`. Run `supabase db reset` to apply from scratch. Studio at http://127.0.0.1:54323, Inbucket (email) at http://127.0.0.1:54324.

**Expo (mobile) client env:** Put Supabase URL and the public (anon / publishable) key in `apps/mobile/.env.local`, not the repo root. Required names in this template: `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (validated in `apps/mobile/src/lib/env.ts` and `packages/db/src/client.native.ts`). The Supabase dashboard “Connect” snippet for Expo may label the key as `EXPO_PUBLIC_SUPABASE_KEY`; use the same string value here under `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` so it stays aligned with web (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). Hosted projects may show the newer `sb_publishable_…` key shape; local CLI usually prints a JWT-style anon key. Both work as the client key for `supabase-js` as long as the role is the public key. For local Docker, copy **Project URL** and **anon key** from `pnpm supabase status` (or Studio Settings > API).

**Keep web and mobile Supabase keys in sync:** after changing `apps/web/.env.local`, run **`pnpm sync-env:mobile`** to regenerate `apps/mobile/.env.local` from the web file (script: `scripts/sync-mobile-env.mjs`).

**Physical device + local API URL:** `http://127.0.0.1:54321` works from the iOS Simulator or Android Emulator on the same machine. A **physical phone** cannot reach the host’s loopback. Use your machine’s **LAN IP** (for example `http://192.168.x.x:54321`) in both `apps/web/.env.local` and `apps/mobile/.env.local` for that workflow, or use a tunnel (for example `supabase link` + hosted project, or ngrok-style forwarding). Ensure Supabase `config.toml` `api` / Studio allows that host if you customize CORS or external URLs.

**Squash-to-main workflow:** Before merging `dev` → `main`, run `supabase migration squash` to consolidate migrations, then `supabase db reset` to verify clean state. See `scripts/squash-to-main.sh` and `docs/decisions/0009-supabase-local-branch-strategy-squash.md`. **Gotcha:** after squashing, the resulting file includes a pg_dump header `SELECT pg_catalog.set_config('search_path', '', false)` where `false` = session-level (not transaction-local). If the Supabase CLI reuses the same DB session for migration then seed, unqualified table references in `seed.sql` fail with "relation does not exist". Fix: add `RESET search_path;` as the very last line of the squashed migration file before running `db reset`.

**`seed.sql` legal pages upsert fix (2026-04-12):** The `ON CONFLICT (slug) DO UPDATE` clause for `legal_pages` rows now explicitly includes `is_published = EXCLUDED.is_published`. Previously, conflicts only updated `title`, `content`, and `updated_at`, so re-seeding (via `supabase db reset`) would silently revert `is_published` to `false` for pages that had been published via the admin UI. Add `is_published` to the `DO UPDATE SET` list in any `seed.sql` upsert targeting `legal_pages` to preserve published state across resets.

**SMTP provider (auth emails):** Pareto configures Resend SMTP in `[auth.email.smtp]` inside `config.toml`. Auth emails (signup, password reset, magic link) route through `smtp.resend.com:465`. The `RESEND_API_KEY` env var is required locally. For production, configure the same values in Supabase Dashboard > Authentication > SMTP Settings. Fork guide Phase C+E (via `/setup-providers`), `docs/integrations/setup-providers.md`, and `docs/operations-sop/email-resend-setup.md` cover provider swap (Postmark, SendGrid, etc.).

## 13. Rate Limiting

Pareto ships with the Supabase GoTrue rate limiter explicitly tuned for a brute-force baseline. Forkers can extend with additional layers as their traffic profile evolves.

**Shipped defaults (`supabase/config.toml`, `[auth.rate_limit]`):**

| Limit | Value | Rationale |
|-------|-------|-----------|
| `sign_in_sign_ups` | `10` per 5 min per IP (120/h) | Lowered from Supabase default 30 to frustrate credential stuffing without blocking legitimate retries. |
| `token_verifications` | `10` per 5 min per IP | Lowered from 30 to stop OTP / magic-link grinding. |
| `token_refresh` | `150` per 5 min per IP | Left at Supabase default; refresh is not a brute-force vector and SDKs are chatty. |
| `email_sent` | `30` per hour | Raised from 2/h (2/h locked out legitimate users on the third email and blocked E2E tests). See `agent-os/standards/global/rate-limits.md` + ADR-0109. Tighten further before opening signup at scale. |
| `sms_sent` | `30` per hour | Default; tighten if SMS costs become a vector. |
| `anonymous_users` | `30` per hour per IP | Default; only active when `enable_anonymous_sign_ins = true`. |

Apply the same values to remote projects via `supabase db push` or Supabase Dashboard > Authentication > Rate Limits. Dashboard values override local config in production, so keep them in sync.

**Layers Pareto does NOT ship (deferred to forkers per their needs):**

| Layer | Tool | When to add |
|-------|------|------------|
| API routes (Next.js) | Vercel WAF or `@vercel/edge` rate limiting | Before public launch if you expose untrusted endpoints |
| Edge Functions | Custom limiter or Upstash `@upstash/ratelimit` | When exposing public endpoints |
| RPC functions | `pg_rate_limiter` extension or application-level | When RPCs are called from untrusted clients |
| CAPTCHA (`[auth.captcha]`) | hCaptcha / Turnstile | If brute-force pressure exceeds what rate limits alone can absorb |

**Why the template tunes these values instead of leaving Supabase defaults:** the default `sign_in_sign_ups = 30` and `token_verifications = 30` are permissive enough that the 2026-03-31 security review flagged the template as missing brute-force protection. Tightening to 10 ships a sane floor while staying inside `config.toml` (no application middleware, no extra dependencies). Forks can relax the values if their UX needs more headroom, but the floor is now deliberate, not accidental.
