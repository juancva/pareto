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
| `is_admin()` | `boolean` | STABLE SECURITY DEFINER | INVOKER | Checks if current user has the `admin` role in their tenant; used in admin-only RLS policies |

## RPC Functions (P0 — Shipped)

| Function | Description | Inputs | Outputs | Auth | File |
|----------|-------------|--------|---------|------|------|
| `get_my_profile()` | Returns current user's profile row with roles array | none | `profiles` row + `roles text[]` | authenticated | `supabase/migrations/2026031503*` |
| `update_my_profile(display_name, avatar_url)` | Updates own profile; only non-NULL params applied | `display_name text`, `avatar_url text` | void | authenticated | `supabase/migrations/2026031503*` |
| `get_app_settings()` | Returns merged global + current-tenant key-value settings | none | `app_settings[]` | authenticated | `supabase/migrations/2026031503*` |
| `upsert_app_setting(key, value)` | Inserts or updates a tenant-scoped setting; admin-only via RLS | `key text`, `value jsonb` | void | authenticated (admin via RLS) | `supabase/migrations/2026031503*` |
| `get_tenant_members(page, search)` | Paginated list of tenant members with roles; admin-only | `page int`, `search text` | table of member rows | authenticated (SECURITY DEFINER + explicit admin check) | `supabase/migrations/2026031503*` |
| `assign_role(user_id, role_name)` | Assigns a role to a user within the caller's tenant; admin-only | `user_id uuid`, `role_name text` | void | authenticated (SECURITY DEFINER + explicit admin check) | `supabase/migrations/2026031503*` |
| `revoke_role(user_id, role_name)` | Soft-deletes a role assignment (sets `deleted_at`); admin-only | `user_id uuid`, `role_name text` | void | authenticated (SECURITY DEFINER + explicit admin check) | `supabase/migrations/2026031503*` |
| `log_event(level, source, message, context)` | Inserts structured log entry into `system_logs` bypassing RLS | `level text`, `source text`, `message text`, `context jsonb` | void | authenticated + anon + service_role (SECURITY DEFINER) | `supabase/migrations/2026031503*` |

## RPC Functions (P1 — Pending)

| Function | Description |
|----------|-------------|
| `track_event(event_type, metadata)` | Inserts into `system_events`, capturing `auth.uid()` as actor |

## Related Standards

- See `agent-os/standards/supabase/rpc-first.md`
- See `agent-os/standards/supabase/type-safe-rpc.md`
