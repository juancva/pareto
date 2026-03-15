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
| `get_my_profile()` | Returns current user's profile + org roles array; raises `28000` if not authenticated | none | `json` (profile + roles) | authenticated | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `update_my_profile(...)` | Updates own profile fields; non-NULL sets value, `p_clear_*=true` sets NULL; validates lengths (first/last_name 2–100) and avatar_url format (https://, ≤ 2048); returns updated profile | `p_first_name text`, `p_last_name text`, `p_avatar_url text`, `p_timezone text`, `p_clear_first_name boolean`, `p_clear_last_name boolean`, `p_clear_avatar_url boolean`, `p_clear_timezone boolean` | `json` (updated profile) | authenticated | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `get_app_settings()` | Returns all global app settings ordered by key | none | `SETOF app_settings` | authenticated | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `upsert_app_setting(key, value, description)` | Inserts or updates a global setting; validates key format (`^[a-z][a-z0-9_]{1,63}$`); explicit `is_admin()` check (SECURITY DEFINER bypasses RLS) | `p_key text`, `p_value jsonb`, `p_description text DEFAULT NULL` | `app_settings` | authenticated (app admin via explicit check) | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `get_organization_members(org_id, page, search)` | Paginated org member list with roles; single-query with `COUNT(*) OVER()`; clamps page ≥ 1; escapes ILIKE wildcards; explicit `is_org_admin()` check | `p_org_id uuid`, `p_page int DEFAULT 1`, `p_search text DEFAULT ''` | `json` (`{members, total, page, pages}`) | authenticated (org admin via explicit check, SECURITY DEFINER) | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `assign_role(user_id, role_slug, org_id)` | Assigns role to a user in an org; reactivates soft-deleted assignment if found; verifies target user belongs to the org; explicit `is_org_admin()` check | `p_user_id uuid`, `p_role_slug text`, `p_org_id uuid` | `json` (assignment record) | authenticated (org admin via explicit check, SECURITY DEFINER) | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `revoke_role(user_id, role_slug, org_id)` | Soft-deletes a role assignment (sets `deleted_at`); raises `P0002` if not found; explicit `is_org_admin()` check | `p_user_id uuid`, `p_role_slug text`, `p_org_id uuid` | void | authenticated (org admin via explicit check, SECURITY DEFINER) | `supabase/migrations/20260315032300_core_rpcs.sql` |
| `log_event(level, source, message, context)` | Inserts structured log entry into `system_logs` bypassing RLS; granted to `authenticated` and `service_role` only (anon grant removed) | `level text`, `source text`, `message text`, `context jsonb` | void | authenticated + service_role (SECURITY DEFINER) | `supabase/migrations/20260315032400_system_logging.sql` |

## RPC Functions (P1 — Pending)

| Function | Description |
|----------|-------------|
| `track_event(event_type, metadata)` | Inserts into `system_events`, capturing `auth.uid()` as actor |

## Related Standards

- See `agent-os/standards/supabase/rpc-first.md`
- See `agent-os/standards/supabase/type-safe-rpc.md`
