---
TITLE: Database Functions (RPC) Inventory
AI_CONTEXT: DRY Guard -- check before creating any new RPC or database function.
DEPENDENCIES:
  - ./routes.md
  - ../../database/supabase-foundation.md
TECH:
  - supabase
  - nextjs
STATUS: active
---

# Database Functions (RPC) Inventory

All functions use `SET search_path = pg_temp, pg_catalog, public` for injection prevention. Full reference with extension patterns and RLS helper functions: `docs/database/supabase-foundation.md`.

## RLS Helper Functions (internal — not exposed to frontend)

| Function | Returns | Type | Auth | Description |
|----------|---------|------|------|-------------|
| `get_my_organization_id()` | `uuid` | STABLE SECURITY DEFINER | — | Reads `profiles.organization_id` for the current user; cached by query planner for use in RLS policies | `supabase/migrations/20260315032200_core_rls.sql` |
| `is_admin()` | `boolean` | STABLE SECURITY DEFINER | — | Checks if current user has app-level `admin` role (`profiles.role = 'admin'`); used in admin-only RLS policies and SECURITY DEFINER RPCs | `supabase/migrations/20260315032200_core_rls.sql` |
| `is_org_admin(p_org_id)` | `boolean` | STABLE SECURITY DEFINER | — | Checks if current user has `admin` or `owner` org-level role in a specific organization; used in org-scoped SECURITY DEFINER RPCs | `supabase/migrations/20260315032200_core_rls.sql` |

## RPC Functions (P0 — Shipped)

| Function | Description | Inputs | Outputs | Auth | File |
|----------|-------------|--------|---------|------|------|
| `get_my_profile()` | Returns current user's profile + organization name + org roles array; JOINs `organizations` for `organization_name`; raises `28000` if not authenticated | none | `json` (profile + org name + roles) | authenticated | `supabase/migrations/20260318151511_org_auto_create.sql` |
| `update_my_profile(...)` | Updates own profile fields; SECURITY DEFINER (needs org write); all text inputs TRIMmed; empty/whitespace treated as NULL; non-NULL sets value, `p_clear_*=true` sets NULL; validates lengths (first/last_name 2–100) and avatar_url (https://, ≤ 2048); auto-updates org name when `first_name` changes if `is_name_custom = false` | `p_first_name text`, `p_last_name text`, `p_avatar_url text`, `p_timezone text`, `p_clear_first_name boolean`, `p_clear_last_name boolean`, `p_clear_avatar_url boolean`, `p_clear_timezone boolean` | `json` (updated profile) | authenticated | `supabase/migrations/20260318151511_org_auto_create.sql` |
| `update_my_organization_name(p_name)` | Manually sets organization name and locks auto-naming permanently (`is_name_custom = true`); SECURITY DEFINER; validates name 2–100 chars; raises `28000` if inactive; returns updated org object | `p_name text` | `json` (org `id`, `name`, `slug`, `is_name_custom`) | authenticated | `supabase/migrations/20260318151511_org_auto_create.sql` |
| `get_app_settings()` | Returns global app settings ordered by key; exposes only `key`, `value`, `description` — audit fields, `is_public`, and `value_type` excluded | none | `TABLE(key text, value jsonb, description text)` | authenticated | `supabase/migrations/20260316011741_review_round6_fixes.sql` |
| `get_public_app_settings()` | Returns public settings (`is_public = true`) ordered by key; exposes only `key`, `value`, `description`; anonymous-safe | none | `TABLE(key text, value jsonb, description text)` | anon + authenticated | `supabase/migrations/20260316011741_review_round6_fixes.sql` |
| `upsert_app_setting(key, value, description, value_type, is_public)` | Inserts or updates a global setting; validates key format; ON CONFLICT clears `deleted_at`/`deleted_by` and updates `value_type`/`is_public`; explicit `is_admin()` check (SECURITY DEFINER) | `p_key text`, `p_value jsonb`, `p_description text`, `p_value_type text DEFAULT 'string'`, `p_is_public boolean DEFAULT false` | `app_settings` | authenticated (app admin via explicit check) | `supabase/migrations/20260315040000_review_fixes.sql` |
| `get_organization_members(org_id, page, search)` | Paginated org member list with roles; SECURITY DEFINER required — INVOKER breaks multi-org (user_roles RLS filters by caller's org, not `p_org_id`); cross-org guard: `get_my_organization_id()` must equal `p_org_id` before `is_org_admin()` check; filters deactivated (`deactivated_at IS NULL`) and deleted profiles; clamps page ≥ 1; escapes ILIKE wildcards; roles aggregated via correlated subquery | `p_org_id uuid`, `p_page int DEFAULT 1`, `p_search text DEFAULT ''` | `json` (`{members, total, page, pages}`) | authenticated (org admin via explicit check, SECURITY DEFINER) | `supabase/migrations/20260316012633_review_round7_fixes.sql` |
| `assign_role(user_id, role_slug, org_id)` | Assigns role to a user in an org; normalizes slug to lowercase; cross-org guard: `get_my_organization_id()` must equal `p_org_id`; owner-only restriction for assigning the `owner` role; idempotent (returns existing if active duplicate found); race condition guard via `unique_violation` handler; reactivates soft-deleted assignment if found; verifies target user belongs to the org | `p_user_id uuid`, `p_role_slug text`, `p_org_id uuid` | `json` (assignment record) | authenticated (org admin via explicit check, SECURITY DEFINER) | `supabase/migrations/20260316012633_review_round7_fixes.sql` |
| `revoke_role(user_id, role_slug, org_id)` | Soft-deletes a role assignment; normalizes slug to lowercase; cross-org guard: `get_my_organization_id()` must equal `p_org_id`; self-revocation guard: caller cannot revoke their own `admin` or `owner` role; owner-only restriction for revoking `owner` role; last-owner guard prevents orphaning org (uses `FOR UPDATE` to prevent TOCTOU race); raises `P0002` if not found | `p_user_id uuid`, `p_role_slug text`, `p_org_id uuid` | void | authenticated (org admin via explicit check, SECURITY DEFINER) | `supabase/migrations/20260316012633_review_round7_fixes.sql` |
| `log_event(level, source, message, context)` | Inserts structured log entry into `system_logs` bypassing RLS; validates level enum (`error`/`warn`/`info`/`debug`), truncates source (255 chars), message (4 096 chars), and rejects context >64 KB; restricted to `service_role` only (authenticated grant revoked) | `level text`, `source text`, `message text`, `context jsonb DEFAULT '{}'` | void | service_role only (SECURITY DEFINER) | `supabase/migrations/20260315040000_review_fixes.sql` |
| `log_audit_event(user_id, action, entity_type, entity_id, before_data, after_data, ip_address)` | Inserts an immutable audit trail entry into `audit_logs`, bypassing RLS via SECURITY DEFINER; all non-action params optional | `p_user_id uuid`, `p_action text`, `p_entity_type text`, `p_entity_id text`, `p_before_data jsonb`, `p_after_data jsonb`, `p_ip_address text` | void | service_role only (SECURITY DEFINER; authenticated grant revoked in `20260316042633_logging_security_fixes.sql`) | `supabase/migrations/20260316032201_three_logging_tables.sql` |
| `log_analytics_event(user_id, event_name, properties, session_id)` | Inserts a server-side analytics event into `analytics_events`, bypassing RLS via SECURITY DEFINER; all params optional | `p_user_id uuid`, `p_event_name text`, `p_properties jsonb`, `p_session_id text` | void | service_role only (SECURITY DEFINER; authenticated grant revoked in `20260316042633_logging_security_fixes.sql`) | `supabase/migrations/20260316032201_three_logging_tables.sql` |
| `log_integration_event(service, direction, status_code, request_summary, response_summary, duration_ms)` | Inserts an inbound/outbound third-party API call record into `integration_logs`, bypassing RLS via SECURITY DEFINER; `direction` must be `inbound` or `outbound` | `p_service text`, `p_direction text`, `p_status_code int`, `p_request_summary text`, `p_response_summary text`, `p_duration_ms int` | void | service_role only (SECURITY DEFINER; authenticated grant revoked in `20260316042633_logging_security_fixes.sql`) | `supabase/migrations/20260316032201_three_logging_tables.sql` |

## RPC Functions (P1D — Pending)

| Function | Description | Inputs | Outputs | Auth | File |
|----------|-------------|--------|---------|------|------|
| `deactivate_my_account()` | Soft-deactivates the current user's account — sets `deactivated_at` and `deactivated_by` on `profiles`. Called by `danger-zone.tsx` with typed-DELETE confirmation. Not yet implemented — blocked on Phase 1D. | none | void | authenticated | pending |

## Related Standards

- See `agent-os/standards/supabase/rpc-first.md`
- See `agent-os/standards/supabase/type-safe-rpc.md`
