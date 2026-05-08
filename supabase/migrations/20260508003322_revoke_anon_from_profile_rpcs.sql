-- Revoke EXECUTE on profile RPCs from anon (and PUBLIC) for defense-in-depth.
--
-- Context: get_my_profile() and update_my_profile(...) both internally check
-- `auth.uid() IS NULL` and RAISE EXCEPTION with ERRCODE 28000, so anon callers
-- were already blocked at runtime. This migration aligns the GRANT footprint
-- with ADR-0072 (revoke anon from privileged RPCs).
--
-- Why REVOKE FROM PUBLIC, not just FROM anon: Postgres grants EXECUTE to
-- PUBLIC by default on new functions. PUBLIC is an implicit grant for all
-- roles, so REVOKE FROM anon alone is a no-op while PUBLIC retains EXECUTE.
-- Explicit grants to authenticated and service_role (in the baseline migration)
-- are NOT affected by REVOKE FROM PUBLIC, so the app and edge functions keep
-- working unchanged.
--
-- Defense-in-depth: even if a future bug removes the auth.uid() check inside
-- the function body, the GRANT layer still blocks unauthenticated callers.

-- Public anon-readable: get_my_profile()
REVOKE EXECUTE ON FUNCTION public.get_my_profile() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_my_profile() FROM anon;

-- Public anon-writable: update_my_profile(...)
REVOKE EXECUTE ON FUNCTION public.update_my_profile(
  p_first_name text,
  p_last_name text,
  p_avatar_url text,
  p_timezone text,
  p_clear_first_name boolean,
  p_clear_last_name boolean,
  p_clear_avatar_url boolean,
  p_clear_timezone boolean
) FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.update_my_profile(
  p_first_name text,
  p_last_name text,
  p_avatar_url text,
  p_timezone text,
  p_clear_first_name boolean,
  p_clear_last_name boolean,
  p_clear_avatar_url boolean,
  p_clear_timezone boolean
) FROM anon;
