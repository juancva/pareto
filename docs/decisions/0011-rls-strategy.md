---
ID: ADR-0011
TITLE: RLS Strategy — Tenant Isolation with Role-Based Access
AI_CONTEXT: Load when discussing RLS policies, tenant isolation, role-based access, or security architecture
DEPENDENCIES:
  - ../architecture/technical-inventory/functions.md
---

# 0011. RLS Strategy — Tenant Isolation with Role-Based Access

**Date:** 2026-03-15
**Status:** accepted

## Context and Problem Statement

Phase 1A-1 created 5 core tables (tenants, profiles, roles, user_roles, app_settings) for a multi-tenant architecture. These tables need Row Level Security policies to ensure:
1. Users can only access data within their own tenant
2. Admin users have elevated write access (role management, tenant settings)
3. No anonymous access to any table
4. Soft-deleted records are filtered from reads

The policies must be secure by default while remaining simple enough for a boilerplate that will be forked and extended.

## Considered Options

- **Inline tenant checks in every policy** — repeat `profiles.tenant_id` lookups in each policy
- **Helper functions for DRY policies** — `get_my_tenant_id()` and `is_admin()` as SECURITY DEFINER functions, called from policies
- **Application-layer access control** — skip RLS, enforce in Edge Functions/RPCs only

## Decision

**Helper functions for DRY policies**, with these design choices:

1. **`get_my_tenant_id()`** — returns the current user's `tenant_id` from `profiles`. Eliminates repeated subqueries across 10+ policies.

2. **`is_admin()`** — checks if the current user has the `admin` role (active, not soft-deleted). Centralizes the admin check so role-name changes only require updating one function.

3. **`(SELECT auth.uid())` subquery pattern** — wraps `auth.uid()` in a subquery so the planner evaluates it once per statement instead of once per row. Documented 99%+ speedup at scale.

4. **Soft-delete filtering at RLS level** — all SELECT policies include `deleted_at IS NULL`. Prevents accidentally exposing soft-deleted records even if application code forgets to filter.

5. **INSERT/UPDATE parity enforced** — every business constraint in an INSERT policy is mirrored in the corresponding UPDATE policy. Without this, users could bypass INSERT restrictions by creating a permissive record and then updating it. This is a real exploit class documented in the `rls-pragmatic` standard.

6. **One policy per operation per table** — avoids the OR-merging trap where multiple policies for the same operation widen access unexpectedly.

7. **No INSERT on profiles** — profiles are created exclusively by the `auto_create_profile` trigger (ADR-0010). No user-facing INSERT policy prevents orphaned or duplicate profiles.

## Consequences

- **Helper functions are SECURITY DEFINER** with `SET search_path = pg_temp, pg_catalog, public` to prevent search_path injection. Acceptable because they only read data (STABLE), never write.
- **Performance overhead** of helper function calls is negligible — STABLE functions are cached within a single statement by the planner.
- **Extending for new tables** is straightforward: use `get_my_tenant_id()` and `is_admin()` in new policies. No need to duplicate the tenant/role lookup logic.
- **No anonymous access** — all policies use `TO authenticated`. The `anon` role gets zero rows on every table.
- **Future considerations:** When MFA is added, policies can be tightened with `(auth.jwt() ->> 'aal')::text = 'aal2'` checks without restructuring existing policies.
