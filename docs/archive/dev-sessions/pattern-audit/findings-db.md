# DB Pattern Findings — 2026-05-19

## Critical

None. search_path is set on ALL 58 functions. RLS is active on all 14 tables. No privilege escalation gaps found.

## Should-fix

| # | Location | Category | Description | Bucket |
|---|---|---|---|---|
| S1 | migration:4469-4493 | Grant drift | Log RPCs (`log_audit_event`, `log_email`, `log_event`, `log_integration_event`) granted to `anon` + `authenticated` + `service_role`. Should be `service_role` only (as documented). Runtime `current_setting('role')` gate saves correctness but contract is misleading. | A |
| S2 | migration: 13 write RPCs | Envelope inconsistency | 13 write RPCs return raw entity fields (no `data` wrap). 4 notification/push RPCs use `{data, error: null}` inner wrap. No canonical write envelope. | C |
| S3 | db-functions.md | Inventory drift — 7 RPCs | 7 RPC functions missing from inventory: `admin_update_user_profile`, `assert_internal_role`, `get_alert_email`, `get_notification_flag`, `get_notification_flags`, `get_security_definer_grants`, `update_notification_flag` | A |
| S4 | db-functions.md | Stale output shapes | `get_app_settings` and `get_public_app_settings` — docs show 3 columns, real function returns 5. | A |
| S5 | migration:2835 | search_path minor variant | `upsert_legal_page` has `SET search_path TO 'pg_temp', 'pg_catalog'` (missing `public`). Works only because all refs are fully qualified. Inconsistent with 50 siblings. | B |
| S6 | migration:1745 | search_path minor variant | `is_valid_entity_type` has `'pg_catalog', 'public'` (missing `pg_temp`). Low impact (SECURITY INVOKER, IMMUTABLE) but inconsistent. | B |

## Nice-to-have

| # | Location | Category | Description | Bucket |
|---|---|---|---|---|
| N1 | migration:3139,3107 | Column ordering ADR-0029 | `profiles.theme_preference` and `organizations.is_name_custom` appear after audit fields (ALTER TABLE additions post-baseline). Defer to next squash. | C |
| N2 | migration: legal_pages | FORCE RLS missing | `legal_pages` has ENABLE but not FORCE RLS. Writes go through SECURITY DEFINER RPC. Intentional but unexplained. | C |
| N3 | migration: user_activity | FORCE RLS missing | Same as N2. HOT-update design documented in COMMENT. | C |
| N4 | migration:414 | Audit fields | `bulk_insert_notifications` skips `created_by`/`updated_by`. System-generated, NULL acceptable, but undocumented. | C |
| N5 | migration:957-962 | Envelope naming | Cursor envelope uses `total_count`, offset uses `total`. Minor naming inconsistency. | C |
| N6 | migration:1226 | plpgsql on single-statement | `get_legal_page` uses `LANGUAGE plpgsql` but is a single SELECT. Should be `LANGUAGE sql` for PG inlining. | B |

## RPC Envelope Status

| Function | Type | Envelope compliant? |
|---|---|---|
| `get_admin_audit_logs` | READ cursor | YES |
| `get_admin_users` | READ offset | YES |
| `get_my_notifications` | READ offset | YES |
| `get_organization_members` | READ offset | YES |
| `get_legal_page` | READ single | YES (200+null) |
| 13 write RPCs (update_*, upsert_*, deactivate_*, etc.) | WRITE | INCONSISTENT (raw entity, no data wrap) |
| `register_push_token`, `mark_notification_*`, `bulk_insert_notifications` | WRITE | `{data, error: null}` inner wrap |

## search_path Coverage

**ALL 58 functions covered.** Two minor variants (findings S5, S6) are correctness-preserving but inconsistent.

## RLS Coverage

All 14 tables have ENABLE RLS. 12 have FORCE RLS. INSERT/UPDATE parity verified — no privilege escalation gaps.
