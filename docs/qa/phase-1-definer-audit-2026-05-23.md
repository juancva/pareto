# Phase 1 DEFINER Audit (2026-05-23)

## Context

Pre-flight audit for `Phase 1: Security hardening (SECURITY DEFINER search_path)` of the fork-ready release pipeline. Triggered by `/premortem` finding: applying `SET search_path = ''` blindly to all DEFINER functions could break runtime if any function body has unqualified table refs (e.g., `FROM users` instead of `FROM public.users`).

This audit checks every DEFINER function across all migrations to confirm body refs are schema-qualified before changing `search_path`.

## Methodology

1. Extracted all `CREATE OR REPLACE FUNCTION ... SECURITY DEFINER` blocks from 7 migrations in chronological order.
2. Resolved "final declaration" per function (CREATE OR REPLACE replaces by name+args).
3. For each final declaration without `SET search_path = ''`, grep body for unqualified refs.

Migrations audited:
- `20260519195650_squashed_baseline.sql`
- `20260522053525_storage_hardening.sql`
- `20260522181729_post_squash_security_hardening.sql`
- `20260522182446_slice1_auth_hardening.sql`
- `20260522230314_slice2_db_hardening.sql`
- `20260523021455_slice7_push_token_revoke_anon.sql`
- `20260523190000_harden_protect_profile_fields_searchpath.sql`

## Summary

| Metric | Count |
|---|---|
| Total SECURITY DEFINER functions (final declaration) | 49 |
| With `SET search_path = ''` (max hardening) | 6 |
| With `SET search_path TO 'pg_temp', 'pg_catalog', 'public'` (partial hardening, candidates for upgrade) | 43 |
| With unqualified refs in body (BLOCKED, would break runtime) | **0** |

## Functions WITH `SET search_path = ''` (skip, already ideal)

| Function | Last declared in |
|---|---|
| `broadcast_admin_users_change()` | `squashed_baseline.sql` |
| `broadcast_app_settings_change()` | `squashed_baseline.sql` |
| `broadcast_audit_log_insert()` | `squashed_baseline.sql` |
| `broadcast_legal_pages_change()` | `squashed_baseline.sql` |
| `broadcast_profile_change()` | `squashed_baseline.sql` |
| `protect_profile_fields()` | `harden_protect_profile_fields_searchpath.sql` |

## Functions WITH `SET search_path TO 'pg_temp', 'pg_catalog', 'public'` (43 candidates)

All 43 have refs schema-qualified (`public.*`, `auth.*`, `pg_catalog.*`). Safe to upgrade to `SET search_path = ''` without body rewrites.

| Function | Last declared in |
|---|---|
| `admin_update_user_profile(uuid, text, text, text, bool)` | `squashed_baseline.sql` |
| `assert_internal_role(bool)` | `squashed_baseline.sql` |
| `auto_create_profile()` | `slice2_db_hardening.sql` |
| `bulk_insert_notifications(jsonb)` | `squashed_baseline.sql` |
| `check_user_consent(text, text)` | `squashed_baseline.sql` |
| `confirm_user_file(uuid, text, uuid)` | `squashed_baseline.sql` |
| `create_notification(uuid, text, text, text, jsonb, uuid)` | `squashed_baseline.sql` |
| `create_user_file(text, text, text, bigint, text, text)` | `slice2_db_hardening.sql` |
| `deactivate_user(uuid)` | `squashed_baseline.sql` |
| `delete_stale_push_tokens(jsonb)` | `squashed_baseline.sql` |
| `get_admin_audit_logs(...)` | `slice2_db_hardening.sql` |
| `get_admin_users(int, int, text, text, text, text, text)` | `squashed_baseline.sql` |
| `get_alert_email()` | `squashed_baseline.sql` |
| `get_all_legal_pages()` | `squashed_baseline.sql` |
| `get_my_notifications(int, int)` | `squashed_baseline.sql` |
| `get_my_organization_id()` | `squashed_baseline.sql` |
| `get_notification_flag(text)` | `squashed_baseline.sql` |
| `get_notification_flags()` | `squashed_baseline.sql` |
| `get_organization_members(uuid, int, int, text)` | `squashed_baseline.sql` |
| `get_push_tokens_for_users(uuid[])` | `squashed_baseline.sql` |
| `get_security_definer_grants()` | `squashed_baseline.sql` |
| `get_unread_notification_count()` | `squashed_baseline.sql` |
| `is_admin()` | `squashed_baseline.sql` |
| `is_last_active_admin(uuid)` | `squashed_baseline.sql` |
| `is_org_admin(uuid)` | `squashed_baseline.sql` |
| `log_analytics_event(uuid, text, jsonb, text)` | `squashed_baseline.sql` |
| `log_audit_event(uuid, text, text, text, jsonb, jsonb, text)` | `slice1_auth_hardening.sql` |
| `log_email(text, text, text, text, text, text, jsonb)` | `slice1_auth_hardening.sql` |
| `log_event(text, text, text, jsonb)` | `squashed_baseline.sql` |
| `log_integration_event(text, text, int, text, text, int)` | `slice1_auth_hardening.sql` |
| `mark_all_notifications_read()` | `squashed_baseline.sql` |
| `mark_notification_read(bigint)` | `squashed_baseline.sql` |
| `reactivate_user(uuid)` | `squashed_baseline.sql` |
| `record_consent(text, text, inet, text)` | `squashed_baseline.sql` |
| `register_push_token(text, text, text)` | `squashed_baseline.sql` |
| `soft_delete_user_file(uuid)` | `squashed_baseline.sql` |
| `touch_user_activity()` | `squashed_baseline.sql` |
| `update_member_role(uuid, text, uuid)` | `squashed_baseline.sql` |
| `update_my_organization_name(text)` | `squashed_baseline.sql` |
| `update_my_profile(text, text, text, text, text, bool, bool, bool, bool)` | `squashed_baseline.sql` |
| `update_notification_flag(text, bool)` | `squashed_baseline.sql` |
| `update_user_app_role(uuid, text)` | `squashed_baseline.sql` |
| `upsert_app_setting(text, jsonb, text, text, bool)` | `squashed_baseline.sql` |
| `upsert_legal_page(text, text, text, bool, timestamptz, uuid)` | `squashed_baseline.sql` |

Special case: `upsert_legal_page` had `SET search_path TO 'pg_temp', 'pg_catalog'` (without `public`), already more restrictive than the rest. Body uses `public.*` FQN throughout. Safe to upgrade.

## Functions BLOCKED (would break runtime)

**None.** All 49 SECURITY DEFINER functions have body refs schema-qualified.

## Recommendation

**ALL SAFE.** Phase 1b can apply `SET search_path = ''` to the 43 candidates in a single migration. No body rewrites required.

Strategy:
1. One migration `<ts>_harden_definer_searchpath_empty.sql` with 43 `CREATE OR REPLACE FUNCTION` statements (each identical to current body, only changing `SET search_path TO ...` -> `SET search_path = ''`).
2. `supabase db reset` to verify migration applies.
3. Smoke test: signup new user (triggers `auto_create_profile` -> `log_event`), verify profile row created. This validates that the new search_path doesn't break trigger chains.
4. Update inventory + ADR.

## Premortem outcome

The hidden assumption flagged by `/premortem` ("function bodies may have unqualified refs") was **verified false**. The codebase already had this discipline. Phase 1 risk is downgraded from heavy to medium.
