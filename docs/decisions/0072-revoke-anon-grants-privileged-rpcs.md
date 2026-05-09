---
ID: ADR-0072
TITLE: Revoke Anon Grants on Privileged RPCs
AI_CONTEXT: Load when creating or reviewing GRANT/REVOKE statements on Supabase functions
DEPENDENCIES: []
---

# 0072. Revoke Anon Grants on Privileged RPCs

**Date:** 2026-04-12
**Status:** Accepted

## Context and Problem Statement

A security review found that 14 Supabase functions (logging RPCs, admin RPCs, and user-facing mutation RPCs) were callable by the `anon` role. While RLS and internal `auth.uid()` checks provide defense-in-depth, anon-callable logging functions enable DoS via fake audit trails, and anon-callable admin functions violate the principle of least privilege.

This is especially critical for Pareto as a forkable template: every fork inherits these grants.

## Decision Outcome

**Chosen:** Revoke `anon` from all 14 functions. Grant `authenticated` where it was missing (logging functions only had `anon` + `service_role`). `service_role` retains access on all functions.

Migration: `supabase/migrations/20260412204401_fix_search_path_security.sql`

### Categories affected

- **Logging functions (5):** `log_event`, `log_audit_event`, `log_analytics_event`, `log_integration_event`, `log_email`
- **Admin functions (7):** `deactivate_user`, `reactivate_user`, `update_user_app_role`, `get_admin_users`, `get_admin_audit_logs`, `upsert_legal_page`, `bulk_insert_notifications`
- **User mutation functions (2):** `deactivate_my_account`, `auto_create_profile`

> **Note (2026-05-08):** `deactivate_my_account` was dropped via migration `20260508130000_drop_deactivate_my_account.sql`. The anon-revocation pattern in this ADR remains the standard for any future user-mutation RPC. Decision remains valid.

### Consequences

- Unauthenticated callers cannot flood logging tables or invoke admin operations.
- `auto_create_profile` trigger still fires via `service_role` during signup (the trigger runs as SECURITY DEFINER with service_role context).
- New functions must explicitly declare GRANT to `authenticated` and/or `service_role` only. Never grant to `anon` unless the function is genuinely public.
