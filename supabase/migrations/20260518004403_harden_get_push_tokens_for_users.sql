-- iter-6 Wave 2 P1 security fix
--
-- Problem: `get_push_tokens_for_users(uuid[])` is SECURITY DEFINER with no
-- role gate and was granted EXECUTE to anon AND authenticated. Any caller
-- could fetch (token, platform, user_id) for ANY UUIDs they supply,
-- enabling push-token enumeration and downstream push-spam via Expo's
-- public send endpoint.
--
-- Sibling `delete_stale_push_tokens` already follows the correct pattern
-- (current_setting('role', true) gate + service_role-only GRANT). This
-- migration aligns get_push_tokens_for_users to that pattern.
--
-- Rollback: re-grant to anon, authenticated and remove the role gate
-- (not recommended; restores the info-disclosure surface).

CREATE OR REPLACE FUNCTION public.get_push_tokens_for_users(p_user_ids uuid[])
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_result json;
BEGIN
  -- Defense-in-depth: only service_role (Edge Functions) or direct DB may call.
  -- Pattern mirrors delete_stale_push_tokens.
  IF current_setting('role', true) IS NOT NULL
     AND current_setting('role', true) NOT IN ('service_role', 'supabase_admin', 'postgres', 'none') THEN
    RAISE EXCEPTION 'service_role required'
      USING ERRCODE = '42501';
  END IF;

  SELECT json_agg(json_build_object(
    'user_id', pt.user_id,
    'token',   pt.token,
    'platform', pt.platform
  ))
  INTO v_result
  FROM public.push_tokens pt
  WHERE pt.user_id = ANY(p_user_ids);

  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

-- Revoke prior anon + authenticated grants; keep only service_role.
REVOKE ALL ON FUNCTION public.get_push_tokens_for_users(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_push_tokens_for_users(uuid[]) FROM anon;
REVOKE ALL ON FUNCTION public.get_push_tokens_for_users(uuid[]) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.get_push_tokens_for_users(uuid[]) TO service_role;

COMMENT ON FUNCTION public.get_push_tokens_for_users(uuid[]) IS
  'Fetch push tokens for given user IDs. Internal: service_role only (Edge Functions / direct DB). Direct authenticated/anon callers blocked by REVOKE and by the internal current_setting(''role'') gate (defense-in-depth). Matches delete_stale_push_tokens pattern.';
