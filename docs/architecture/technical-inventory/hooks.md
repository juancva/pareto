---
TITLE: React Hooks Inventory
AI_CONTEXT: DRY Guard -- check before creating any new React hook.
DEPENDENCIES:
  - ./db-functions.md
  - ./edge-functions.md
TECH:
  - nextjs
  - supabase
STATUS: active
---

# React Hooks Inventory

All hooks are client-only (`"use client"`). Each creates a fresh `createClient()` inside `queryFn`/`mutationFn` — never stored in module scope (Fluid compute requirement). Error handling goes through `toAppError()` (`lib/supabase/errors.ts`), which maps PostgREST codes to user-friendly messages and reports raw errors via `reportError()`.

## Utility Helpers

| Helper | Type | Description | File |
|--------|------|-------------|------|
| `toAppError(error)` | utility | Maps a `PostgrestError` to a user-friendly `Error`; logs raw error via `reportError()` | `lib/supabase/errors.ts` |

## Hooks (P0 — Shipped)

| Hook | Type | Calls | Description | File |
|------|------|-------|-------------|------|
| `useProfile()` | query | `get_my_profile` | Fetches current user profile + roles; includes runtime shape guard (`isProfileRaw`) | `lib/hooks/use-profile.ts` |
| `useUpdateProfile()` | mutation | `update_my_profile` | Updates `displayName`/`avatarUrl`; pass `null` to clear a field (maps to `p_clear_*` RPC params); invalidates profile cache on success | `lib/hooks/use-profile.ts` |
| `useAppSettings()` | query | `get_app_settings` | Fetches global + tenant settings; uses `CACHE_TIERS.STABLE` stale time | `lib/hooks/use-app-settings.ts` |
| `useUpsertAppSetting()` | mutation | `upsert_app_setting` | Creates or updates a tenant-scoped setting; admin-only (enforced by RLS); invalidates settings cache on success | `lib/hooks/use-app-settings.ts` |

## Related Standards

- See `agent-os/standards/react-query/query-key-factory.md`
- See `agent-os/standards/react-query/staletime-tiers.md`
