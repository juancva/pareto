-- Custom Access Token Hook: inject app_role into the JWT (ADR-0129).
--
-- WHY THIS FILE EXISTS (read before deleting or "cleaning up"):
-- Before this hook, app_role lived ONLY in public.profiles and was never in the
-- token. Every login path resolved the role differently (or not at all), each
-- paying a get_my_profile round-trip. ADR-0129 puts app_role in the JWT so the
-- proxy can role-gate at the edge with zero DB and all login paths resolve the
-- role consistently and instantly.
--
-- THE CLAIM IS AN OPTIMIZATION, NOT A HARD DEPENDENCY (ADR-0129 key principle):
-- When the claim is absent or stale, gating degrades to the server-side
-- requireRole + RLS floor (always live) and redirect degrades to the existing
-- resolveRedirectByRole DB round-trip. Nothing breaks; it is only slower. This
-- hook FAILS OPEN: if profile lookup raises or returns nothing, token issuance
-- proceeds untouched. A hook that throws would brick EVERY login (not just admin).
--
-- TWO INVIOLABLE CONTRACTS (breaking either is a security incident):
--   1. The claim is named EXACTLY app_role, NEVER role. `role` is the reserved
--      Postgres-role claim that drives the RLS role (authenticated/anon).
--      Overwriting it breaks all RLS.
--   2. The function returns the FULL event object (claims included), never just
--      {app_role}. Dropping base claims (sub, exp, aud, role) invalidates the token.
--
-- Authoritative source for the hook shape + grants:
--   https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook
--
-- Consumers of the app_role claim:
--   apps/web/lib/supabase/proxy.ts          (edge-gate fast-path, Phase 3)
--   apps/web/lib/auth/resolve-destination.ts (role-aware redirect, Phase 2)
--
-- The hook runs as supabase_auth_admin (Supabase invokes it during token
-- issuance). It is NOT SECURITY DEFINER: the official pattern relies on the
-- explicit GRANTs below so the hook runs with the auth-admin's own privileges.
--
-- Re-running is safe: CREATE OR REPLACE, GRANT/REVOKE are idempotent, the policy
-- is dropped-then-created.

-- ============================================================================
-- Section 1: the hook function.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_claims  jsonb;
  v_app_role text;
BEGIN
  -- Existing claims (sub, exp, aud, role, ...). MUST be preserved in full.
  v_claims := event->'claims';

  -- Read the role for this user. deleted_at IS NULL: a soft-deleted profile
  -- has no active role, so it falls through to the 'standard' default below.
  SELECT p.app_role
    INTO v_app_role
    FROM public.profiles AS p
   WHERE p.id = (event->>'user_id')::uuid
     AND p.deleted_at IS NULL;

  -- Add app_role (NEVER 'role'). coalesce keeps the fail-safe NON-admin default
  -- when no active profile row exists (fresh signup mid-provisioning, etc.).
  v_claims := jsonb_set(
    v_claims,
    '{app_role}',
    to_jsonb(coalesce(v_app_role, 'standard'))
  );

  -- Return the FULL event with updated claims, never a bare {app_role}.
  RETURN jsonb_set(event, '{claims}', v_claims);
EXCEPTION
  -- FAIL OPEN (anti-brick): token issuance must NEVER break because of this hook.
  -- If anything raises (lookup error, cast failure), emit the event untouched.
  -- The server-side requireRole floor still enforces correctness.
  WHEN OTHERS THEN
    RETURN event;
END;
$$;

COMMENT ON FUNCTION public.custom_access_token_hook(jsonb) IS
  'ADR-0129: injects app_role into the JWT claims for edge role-gating + role-aware redirect. Optimization only (fails open; requireRole + RLS are the correctness floor). Claim is named app_role, never role. Consumers: apps/web/lib/supabase/proxy.ts, apps/web/lib/auth/resolve-destination.ts.';

-- ============================================================================
-- Section 2: grants (CRITICAL -- a missing grant bricks ALL logins, not just admin).
-- ============================================================================
-- The hook runs as supabase_auth_admin during token issuance.
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) TO supabase_auth_admin;

-- supabase_auth_admin must be able to read the role. See Section 3 for the RLS
-- policy that makes this GRANT actually return rows (profiles has FORCE RLS).
GRANT SELECT ON TABLE public.profiles TO supabase_auth_admin;

-- Least privilege: only the auth admin may run the hook. No end user should.
REVOKE EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) FROM authenticated, anon, PUBLIC;

-- ============================================================================
-- Section 3: RLS read policy for supabase_auth_admin (required by FORCE RLS).
-- ============================================================================
-- public.profiles has FORCE ROW LEVEL SECURITY and every SELECT policy is scoped
-- TO authenticated. supabase_auth_admin is NOT a BYPASSRLS role, so under FORCE
-- RLS a bare GRANT SELECT returns ZERO rows: the hook would read NULL for every
-- user and silently default everyone to 'standard' (admins never get the claim).
-- This read-only, single-role policy lets the hook see the row it needs. It does
-- NOT widen the end-user surface (authenticated/anon policies are unchanged) and
-- is least privilege: SELECT only, supabase_auth_admin only.
DROP POLICY IF EXISTS "profiles_select_auth_admin" ON public.profiles;
CREATE POLICY "profiles_select_auth_admin"
  ON public.profiles
  FOR SELECT
  TO supabase_auth_admin
  USING (true);
