# Implementation Notes: role-jwt-routing

Plan: agent-os/specs/role-jwt-routing/plan.md
Started: 2026-06-07 23:41

## Design decisions

## Phase 1 - Worktree agent-a76812c5a1f16fd0c

### 23:42 - Added RLS SELECT policy for supabase_auth_admin (beyond plan 1.2)
public.profiles has FORCE ROW LEVEL SECURITY and all SELECT policies are scoped TO authenticated. supabase_auth_admin is not a BYPASSRLS role, so a bare GRANT SELECT (plan 1.2) returns zero rows under FORCE RLS: the hook would read NULL and silently default everyone to 'standard'. Added a read-only profiles_select_auth_admin policy (SELECT TO supabase_auth_admin USING true). Necessary for the feature to work; least privilege (read-only, single role).

### 23:42 - Fail-open via EXCEPTION WHEN OTHERS, STABLE not SECURITY DEFINER
Wrapped the body in EXCEPTION WHEN OTHERS RETURN event so token issuance can never break (anti-brick per ADR-0129). Chose plain STABLE + explicit GRANTs (official Supabase pattern) over SECURITY DEFINER: the hook runs as supabase_auth_admin and the Section 3 policy gives it read access, so DEFINER would add privilege-escalation surface for no benefit.

### Verification gotcha (orchestrator, Phase 1)
Enabling/changing `[auth.hook.custom_access_token]` in config.toml requires `supabase stop && supabase start` for GoTrue to reload the hook env (`GOTRUE_HOOK_CUSTOM_ACCESS_TOKEN_*`). A `db reset` or a `start` on an already-running instance does NOT reload it: the claim silently never appears (login still works, fail-safe). Real login verified after clean restart: admin -> app_role='admin', standard -> app_role='standard', reserved `role` claim preserved. -> Phase 5 fork-guide + dev-start.sh must note this.
