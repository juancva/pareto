---
ID: ADR-0010
TITLE: Audit Triggers — Database-Level Consistency
AI_CONTEXT: Load when discussing audit fields, trigger functions, profile auto-creation, or created_by/updated_by population
DEPENDENCIES:
  - ../architecture/technical-inventory/functions.md
---

# 0010. Audit Triggers — Database-Level Consistency

**Date:** 2026-03-15
**Status:** accepted

## Context and Problem Statement

Phase 1A-1 created 5 core tables (tenants, profiles, roles, user_roles, app_settings), all with 6 audit fields (created_at/by, updated_at/by, deleted_at/by). These fields need to be auto-populated consistently regardless of how data is written — direct queries, RPCs, Edge Functions, or auth triggers. Relying on application-layer code to set these fields is fragile and leads to missing audit data.

Additionally, when a user signs up via Supabase Auth, a corresponding `profiles` row must be created automatically. This trigger runs in a context where `auth.uid()` may not yet be available, so it must explicitly set audit user fields.

## Considered Options

- **Application-layer code** — each insert/update manually sets audit fields
- **moddatetime extension** — handles `updated_at` only, no user tracking, no COALESCE override
- **Custom trigger functions** — database-level, handles both timestamps and user IDs, supports COALESCE overrides

## Decision

Use custom database trigger functions instead of application-layer code or moddatetime:

1. **`set_updated_at()`** — BEFORE UPDATE trigger that sets `updated_at = now()`
2. **`set_audit_user()`** — BEFORE INSERT OR UPDATE trigger that populates `created_by`/`updated_by` from `auth.uid()`, with COALESCE to allow explicit overrides from SECURITY DEFINER functions
3. **`auto_create_profile()`** — AFTER INSERT ON `auth.users`, SECURITY DEFINER to bypass RLS, explicitly sets `created_by`/`updated_by` to `NEW.id` (because `auth.uid()` is unavailable during signup)

All three triggers are applied to every core table. `auto_create_profile` is applied to `auth.users`.

## Consequences

- **Consistency guaranteed:** Audit fields are populated regardless of access path (direct SQL, RPC, Edge Functions, auth hooks)
- **COALESCE pattern:** SECURITY DEFINER functions can set audit users explicitly; the trigger respects pre-set values instead of overwriting them
- **Profile auto-creation:** Prevents race conditions where a user exists in `auth.users` but has no `profiles` row
- **SECURITY DEFINER on `auto_create_profile`:** Required to bypass RLS on profiles table during signup — acceptable because the function only inserts the user's own profile
- **Slight overhead:** One extra function call per write operation (negligible at this scale)
- **moddatetime extension:** Enabled in initial schema but not used — custom functions provide more control
