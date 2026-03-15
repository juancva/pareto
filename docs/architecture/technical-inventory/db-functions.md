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
| `get_my_tenant_id()` | `uuid` | STABLE SECURITY DEFINER | INVOKER | Reads `profiles.tenant_id` for the current user; cached by query planner for use in RLS policies |
| `is_admin()` | `boolean` | STABLE SECURITY DEFINER | INVOKER | Checks if current user has the `admin` role **in their own tenant** (tenant-scoped); used in admin-only RLS policies |

## RPC Functions (P0 — Shipped)

| Function | Description | Inputs | Outputs | Auth | File |
|----------|-------------|--------|---------|------|------|
| `get_my_profile()` | Returns current user's profile + roles array; raises if not authenticated | none | `json` (profile + roles) | authenticated — raises `28000` if `auth.uid()` is NULL | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `update_my_profile(display_name, avatar_url, clear_display_name, clear_avatar_url)` | Updates own profile fields; non-NULL sets value, `p_clear_*=true` sets NULL; validates URL format (https://) and lengths (display_name ≤ 100, avatar_url ≤ 2048); returns updated profile | `p_display_name text`, `p_avatar_url text`, `p_clear_display_name boolean`, `p_clear_avatar_url boolean` | `json` (updated profile) | authenticated | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `get_app_settings()` | Returns merged global + current-tenant key-value settings | none | `SETOF app_settings` | authenticated | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `upsert_app_setting(key, value)` | Inserts or updates a tenant-scoped setting; validates key format (`^[a-z][a-z0-9_]{1,63}$`); admin-only via RLS | `p_key text`, `p_value jsonb` | `app_settings` | authenticated (admin via RLS) | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `get_tenant_members(page, search)` | Paginated member list with roles; single-query with `COUNT(*) OVER()`; clamps page ≥ 1; escapes ILIKE wildcards; admin-only | `p_page int DEFAULT 1`, `p_search text DEFAULT ''` | `json` (`{members, total, page, pages}`) | authenticated (SECURITY DEFINER + explicit admin check) | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `assign_role(user_id, role_name)` | Assigns role to a user in the caller's tenant; reactivates soft-deleted assignment if found; admin-only | `p_user_id uuid`, `p_role_name text` | `json` (assignment record) | authenticated (SECURITY DEFINER + explicit admin check) | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `revoke_role(user_id, role_name)` | Soft-deletes a role assignment (sets `deleted_at`); admin-only | `p_user_id uuid`, `p_role_name text` | void | authenticated (SECURITY DEFINER + explicit admin check) | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `log_event(level, source, message, context)` | Inserts structured log entry into `system_logs` bypassing RLS; granted to `authenticated` and `service_role` only (anon grant removed) | `level text`, `source text`, `message text`, `context jsonb` | void | authenticated + service_role (SECURITY DEFINER) | `supabase/migrations/20260315032400_system_logging.sql` |

## RPC Functions (P1 — Pending)

| Function | Description |
|----------|-------------|
| `track_event(event_type, metadata)` | Inserts into `system_events`, capturing `auth.uid()` as actor |

## Related Standards

- See `agent-os/standards/supabase/rpc-first.md`
- See `agent-os/standards/supabase/type-safe-rpc.md`
