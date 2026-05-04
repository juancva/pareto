-- Phase 1.5A: Close P0 GRANT bypass on bulk_insert_notifications +
-- delete_stale_push_tokens.
--
-- Threat (P0-1, P0-2 in docs/qa/baselines/2026-05-03-security-baseline.md):
--   Both functions are SECURITY DEFINER without an internal role gate.
--     - bulk_insert_notifications: authenticated retains EXECUTE. Any logged-in
--       user can call it from devtools and forge notifications for any user_id
--       (phishing surface inside the trusted app shell).
--     - delete_stale_push_tokens: anon AND authenticated retain EXECUTE.
--       Anonymous requests can delete arbitrary (user_id, token) rows
--       (push notification DoS). Wave 3 missed this revoke entirely.
--   The "Internal: called by send-push Edge Function only" comment does NOT
--   enforce anything. Same threat model that drove Wave 3F (upsert_legal_page).
--
-- Fix (defense-in-depth, two layers):
--   1. Internal role gate at the top of each function body. Mirrors the
--      canonical pattern at check_and_record_webhook_event:319-323. Raises
--      42501 if the caller is not service_role / supabase_admin / postgres.
--   2. REVOKE EXECUTE from PUBLIC, anon, authenticated. Keep service_role.
--      Direct devtools / unauthenticated calls now fail at the grant layer
--      before the gate is even reached.
--
-- Caller impact: NONE. The only legitimate caller is supabase/functions/
-- send-push/index.ts, which uses the service client (service_role). Both
-- the role gate and the GRANT keep that path open.
--
-- Standards: supabase/security-definer-trigger-bypass, supabase/rls-pragmatic,
--            database/migration-safety, database/function-security,
--            global/security-first.
-- Refs: docs/qa/baselines/2026-05-03-security-baseline.md (P0-1, P0-2).

BEGIN;

-- ============================================================
-- 1) bulk_insert_notifications: replace body with role gate
-- ============================================================

CREATE OR REPLACE FUNCTION public.bulk_insert_notifications(p_rows jsonb)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_result json;
BEGIN
  -- Defense-in-depth: only service_role (Edge Functions) or direct DB may call.
  -- Pattern mirrors check_and_record_webhook_event.
  IF current_setting('role', true) IS NOT NULL
     AND current_setting('role', true) NOT IN ('service_role', 'supabase_admin', 'postgres', 'none') THEN
    RAISE EXCEPTION 'service_role required'
      USING ERRCODE = '42501';
  END IF;

  -- p_rows: [{user_id, title, body, type, metadata}]
  WITH inserted AS (
    INSERT INTO public.notifications (user_id, title, body, type, metadata)
    SELECT
      (r->>'user_id')::uuid,
      r->>'title',
      r->>'body',
      COALESCE(r->>'type', 'info'),
      COALESCE(r->'metadata', '{}'::jsonb)
    FROM jsonb_array_elements(p_rows) AS r
    RETURNING id, user_id
  )
  SELECT coalesce(
    json_agg(json_build_object('id', i.id, 'user_id', i.user_id)),
    '[]'::json
  ) INTO v_result
  FROM inserted i;

  RETURN json_build_object('data', v_result, 'error', null);
END;
$$;

ALTER FUNCTION public.bulk_insert_notifications(jsonb) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.bulk_insert_notifications(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bulk_insert_notifications(jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.bulk_insert_notifications(jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.bulk_insert_notifications(jsonb) TO service_role;

COMMENT ON FUNCTION public.bulk_insert_notifications(jsonb) IS
  'Batch insert notifications. Internal: service_role only. '
  'Call via send-push Edge Function which uses the service client. '
  'Direct authenticated callers are blocked by REVOKE and by the internal '
  'current_setting(''role'') gate (defense-in-depth).';

-- ============================================================
-- 2) delete_stale_push_tokens: replace body with role gate
-- ============================================================

CREATE OR REPLACE FUNCTION public.delete_stale_push_tokens(p_pairs jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_deleted int;
BEGIN
  -- Defense-in-depth: only service_role (Edge Functions) or direct DB may call.
  -- Pattern mirrors check_and_record_webhook_event.
  IF current_setting('role', true) IS NOT NULL
     AND current_setting('role', true) NOT IN ('service_role', 'supabase_admin', 'postgres', 'none') THEN
    RAISE EXCEPTION 'service_role required'
      USING ERRCODE = '42501';
  END IF;

  -- p_pairs: [{user_id, token}]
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

ALTER FUNCTION public.delete_stale_push_tokens(jsonb) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.delete_stale_push_tokens(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_stale_push_tokens(jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.delete_stale_push_tokens(jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.delete_stale_push_tokens(jsonb) TO service_role;

COMMENT ON FUNCTION public.delete_stale_push_tokens(jsonb) IS
  'Delete stale push tokens by (user_id, token) pairs. Internal: service_role only. '
  'Call via send-push Edge Function which uses the service client. '
  'Direct authenticated/anon callers are blocked by REVOKE and by the internal '
  'current_setting(''role'') gate (defense-in-depth).';

COMMIT;

-- ============================================================
-- Rollback (manual; do NOT auto-run):
-- ============================================================
-- BEGIN;
--
-- -- 1) Restore prior bulk_insert_notifications body (no role gate).
-- CREATE OR REPLACE FUNCTION public.bulk_insert_notifications(p_rows jsonb)
-- RETURNS json
-- LANGUAGE plpgsql
-- SECURITY DEFINER
-- SET search_path = pg_temp, pg_catalog, public
-- AS $$
-- DECLARE
--   v_result json;
-- BEGIN
--   WITH inserted AS (
--     INSERT INTO public.notifications (user_id, title, body, type, metadata)
--     SELECT
--       (r->>'user_id')::uuid,
--       r->>'title',
--       r->>'body',
--       COALESCE(r->>'type', 'info'),
--       COALESCE(r->'metadata', '{}'::jsonb)
--     FROM jsonb_array_elements(p_rows) AS r
--     RETURNING id, user_id
--   )
--   SELECT coalesce(
--     json_agg(json_build_object('id', i.id, 'user_id', i.user_id)),
--     '[]'::json
--   ) INTO v_result
--   FROM inserted i;
--   RETURN json_build_object('data', v_result, 'error', null);
-- END;
-- $$;
-- GRANT EXECUTE ON FUNCTION public.bulk_insert_notifications(jsonb) TO authenticated;
--
-- -- 2) Restore prior delete_stale_push_tokens body (no role gate).
-- CREATE OR REPLACE FUNCTION public.delete_stale_push_tokens(p_pairs jsonb)
-- RETURNS integer
-- LANGUAGE plpgsql
-- SECURITY DEFINER
-- SET search_path = pg_temp, pg_catalog, public
-- AS $$
-- DECLARE
--   v_deleted int;
-- BEGIN
--   DELETE FROM public.push_tokens pt
--   USING (
--     SELECT (r->>'user_id')::uuid AS uid, r->>'token' AS tkn
--     FROM jsonb_array_elements(p_pairs) AS r
--   ) pairs
--   WHERE pt.user_id = pairs.uid AND pt.token = pairs.tkn;
--   GET DIAGNOSTICS v_deleted = ROW_COUNT;
--   RETURN v_deleted;
-- END;
-- $$;
-- GRANT EXECUTE ON FUNCTION public.delete_stale_push_tokens(jsonb) TO anon;
-- GRANT EXECUTE ON FUNCTION public.delete_stale_push_tokens(jsonb) TO authenticated;
--
-- COMMIT;
