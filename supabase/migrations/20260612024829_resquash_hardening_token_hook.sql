CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_claims  jsonb;
  v_app_role text;
BEGIN
  v_claims := event->'claims';

  SELECT p.app_role
    INTO v_app_role
    FROM public.profiles AS p
   WHERE p.id = (event->>'user_id')::uuid
     AND p.deleted_at IS NULL;

  v_claims := jsonb_set(
    v_claims,
    '{app_role}',
    to_jsonb(coalesce(v_app_role, 'standard'))
  );

  RETURN jsonb_set(event, '{claims}', v_claims);
EXCEPTION
  -- WHY: fail open, because an exception here blocks every login.
  WHEN OTHERS THEN
    RETURN event;
END;
$$;

COMMENT ON FUNCTION public.custom_access_token_hook(jsonb) IS
  'ADR-0129: injects app_role into the JWT claims for edge role-gating + role-aware redirect. Optimization only (fails open; requireRole + RLS are the correctness floor). Claim is named app_role, never role. Consumers: apps/web/lib/supabase/proxy.ts, apps/web/lib/auth/resolve-destination.ts.';

GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) TO supabase_auth_admin;

GRANT SELECT ON TABLE public.profiles TO supabase_auth_admin;

REVOKE EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) FROM authenticated, anon, PUBLIC;

DROP POLICY IF EXISTS "profiles_select_auth_admin" ON public.profiles;
CREATE POLICY "profiles_select_auth_admin"
  ON public.profiles
  FOR SELECT
  TO supabase_auth_admin
  USING (true);
