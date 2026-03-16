---
ID: ADR-0018
TITLE: get_organization_members Must Be SECURITY DEFINER
AI_CONTEXT: Load when modifying get_organization_members or any multi-org RPC that reads across organization boundaries
DEPENDENCIES: [0017-current-setting-role-none-gotcha.md]
---

# 0018. get_organization_members Must Be SECURITY DEFINER

**Date:** 2026-03-15
**Status:** accepted

## Context and Problem Statement

In review round 5, `get_organization_members` was changed from SECURITY DEFINER to SECURITY INVOKER to reduce privilege surface. In round 6, testing revealed this broke multi-org scenarios: the `user_roles_select` RLS policy filters by `get_my_organization_id()` (the caller's profile org), which means an INVOKER function can only see members of the caller's own organization — not the organization being queried.

## Considered Options

- **Restore SECURITY DEFINER** — function bypasses RLS, applies its own WHERE filters
- **Rewrite RLS policies** — change `user_roles_select` to accept a parameter or use a different scoping mechanism
- **Use a helper function** — create a SECURITY DEFINER helper that the INVOKER function calls

## Decision Outcome

**Chosen:** Restore SECURITY DEFINER — simplest fix with proper hardening (`pg_temp` in search_path, `REVOKE ALL FROM PUBLIC`, `deactivated_at IS NULL` filter).

### Consequences

- Function can read user_roles across organizations (required for admin views)
- Must maintain `pg_temp` first in search_path to prevent temp object hijacking
- Must include `deactivated_at IS NULL` filter since RLS no longer enforces it
- Any future multi-org RPC will likely need the same DEFINER pattern
