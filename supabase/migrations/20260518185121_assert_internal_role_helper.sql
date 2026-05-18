-- Migration: extract assert_internal_role() helper + migrate 3 SECURITY DEFINER callers
--
-- Source: post-merge architecture-reviewer S1 (db-review-loop, 2026-05-18).
-- The positive-allowlist role gate was copy-pasted across:
--   - get_push_tokens_for_users (Wave 1B, 20260518045919)
--   - delete_stale_push_tokens  (Wave 3,  20260518053213)
--   - log_event                 (baseline, 20260505135208, still NULL-fail-open)
-- Three copies = extract-at-3 trigger per dev-principles measurable-cost rule.
--
-- The helper is parameterised because the existing callers split into two
-- legitimate modes:
--   - STRICT (default p_allow_direct = false):
--       Service-role only. NULL role and 'none' (direct psql) BOTH fail closed.
--       Used by: get_push_tokens_for_users, delete_stale_push_tokens.
--   - DIRECT-OK (p_allow_direct = true):
--       Tolerates direct psql callers (seed.sql, migrations) where
--       current_setting('role', true) returns 'none'. Used by: log_event.
--
-- Why parameterise instead of two helpers: keeps a single primitive that the
-- standard supabase/security-definer-trigger-bypass already references, and
-- the parameter makes the direct-caller exemption explicit at every call site.
-- A future SECURITY DEFINER author has to spell `p_allow_direct => true` to
-- opt out of fail-closed, instead of silently picking the loose variant.
--
-- Migrating log_event also closes the NULL-fail-open class: previously
--   IF role IS NOT NULL AND role NOT IN (...allowlist..., 'none') THEN RAISE
-- fell open when role was NULL. The new helper rejects NULL whether
-- p_allow_direct is true or false; only the literal 'none' string is
-- accepted under DIRECT-OK mode.
--
-- Rollback: revert this migration restores the inline blocks. Each
-- CREATE OR REPLACE rewrites the function body in place; no DROP needed.

BEGIN;

-- ----------------------------------------------------------------------------
-- 1) Helper: assert_internal_role(p_allow_direct boolean DEFAULT false)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assert_internal_role(p_allow_direct boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_role text;
BEGIN
  v_role := current_setting('role', true);

  -- Direct-OK mode: accept literal 'none' (direct psql in seeds/migrations).
  -- NULL is still rejected: a truly missing GUC is suspicious in any context.
  IF p_allow_direct AND v_role = 'none' THEN
    RETURN;
  END IF;

  -- Strict path: positive allowlist, fails closed on NULL.
  IF v_role IS NULL
     OR v_role NOT IN ('service_role', 'supabase_admin', 'postgres') THEN
    RAISE EXCEPTION 'service_role required'
      USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.assert_internal_role(boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.assert_internal_role(boolean) FROM anon;
REVOKE ALL ON FUNCTION public.assert_internal_role(boolean) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.assert_internal_role(boolean) TO service_role;

COMMENT ON FUNCTION public.assert_internal_role(boolean) IS
  'Defense-in-depth role gate for SECURITY DEFINER internal RPCs. Default mode (p_allow_direct=false) accepts service_role/supabase_admin/postgres and fails closed on NULL or other roles. Pass p_allow_direct=>true to also accept ''none'' (direct psql in seeds/migrations). Standard: supabase/security-definer-trigger-bypass.';


-- ----------------------------------------------------------------------------
-- 2) Migrate get_push_tokens_for_users to use the helper (strict mode)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_push_tokens_for_users(p_user_ids uuid[])
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_result json;
BEGIN
  PERFORM public.assert_internal_role();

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


-- ----------------------------------------------------------------------------
-- 3) Migrate delete_stale_push_tokens to use the helper (strict mode)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_stale_push_tokens(p_pairs jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_deleted int;
BEGIN
  PERFORM public.assert_internal_role();

  DELETE FROM public.push_tokens pt
  USING (
    SELECT (r->>'user_id')::uuid AS uid, r->>'token' AS tkn
    FROM jsonb_array_elements(p_pairs) AS r
  ) pairs
  WHERE pt.user_id = pairs.uid
    AND pt.token   = pairs.tkn;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;


-- ----------------------------------------------------------------------------
-- 4) Migrate log_event to use the helper (direct-OK mode)
-- ----------------------------------------------------------------------------
-- Closes the baseline NULL-fail-open: the previous gate (`role IS NOT NULL AND
-- role NOT IN allowlist`) fell through on NULL role. The new helper rejects
-- NULL regardless of mode; only the literal 'none' string is accepted in
-- DIRECT-OK mode, which preserves seed.sql + migration callers.
--
-- Trade-off acknowledged: a future caller in a role-stripped context (e.g.,
-- session-replication-role tooling that nulls the role GUC) now hard-fails
-- with 42501 instead of silently dropping the log entry. We prefer the loud
-- failure: an aborted txn surfaces the broken caller; a silent log loss
-- hides it. No real-world caller does this today; flagged here so a future
-- audit can find the rationale instead of regressing the gate.
CREATE OR REPLACE FUNCTION public.log_event(
  p_level text,
  p_source text,
  p_message text,
  p_context jsonb DEFAULT '{}'::jsonb
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_temp', 'pg_catalog', 'public'
AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  IF p_level NOT IN ('info', 'warn', 'error', 'debug') THEN
    RAISE EXCEPTION 'Invalid log level: %', p_level
      USING ERRCODE = '22023';
  END IF;

  IF p_source IS NULL OR TRIM(p_source) = '' THEN
    RAISE EXCEPTION 'source is required'
      USING ERRCODE = '22023';
  END IF;

  IF p_message IS NULL OR TRIM(p_message) = '' THEN
    RAISE EXCEPTION 'message is required'
      USING ERRCODE = '22023';
  END IF;

  IF length(p_message) > 4096 THEN
    p_message := left(p_message, 4096);
  END IF;

  IF pg_column_size(p_context) > 65536 THEN
    RAISE EXCEPTION 'context payload exceeds 64KB limit'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.system_logs (level, source, message, context)
  VALUES (p_level, p_source, p_message, p_context);
END;
$$;


-- ----------------------------------------------------------------------------
-- 5) Fix stale COMMENTs on get_push_tokens_for_users / delete_stale_push_tokens
-- ----------------------------------------------------------------------------
-- Edge-cases reviewer N-1: prior COMMENTs claimed "Internal: service_role only
-- (Edge Functions / direct DB)" but the Wave 1B/3 fail-closed gate does NOT
-- accept direct psql (role='none'). Aligning copy with behaviour.
COMMENT ON FUNCTION public.get_push_tokens_for_users(uuid[]) IS
  'Fetch push tokens for given user IDs. Internal: service_role only (Edge Functions). Role gate via public.assert_internal_role() (strict mode, fails closed on NULL/none).';

COMMENT ON FUNCTION public.delete_stale_push_tokens(jsonb) IS
  'Delete stale push tokens by (user_id, token) pairs. Internal: service_role only (Edge Functions). Role gate via public.assert_internal_role() (strict mode, fails closed on NULL/none).';

COMMENT ON FUNCTION public.log_event(text, text, text, jsonb) IS
  'Inserts a structured log entry. SECURITY DEFINER bypasses RLS. Sources: edge-function, rpc, trigger, server-action, seed/migration. Role gate via public.assert_internal_role(p_allow_direct => true) so seed.sql + migrations (role=none) can log.';

COMMIT;
