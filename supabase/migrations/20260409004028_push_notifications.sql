-- ============================================================
-- Push Notifications: push_tokens table + RPC upgrades
-- Phase 6A (Wave 3): Push token registry + SECURITY DEFINER RPCs
-- that match the use-notifications hook contract exactly.
--
-- Context: The notifications table and its RPCs were created in
-- 20260329034049_notifications.sql and aligned in
-- 20260403193625_align_notifications_rpc_response_envelope.sql.
-- This migration:
--   1. Adds push_tokens table (new)
--   2. Replaces get_my_notifications, get_unread_notification_count,
--      mark_notification_read, mark_all_notifications_read with
--      SECURITY DEFINER versions + correct auth guards
--   3. Adds register_push_token RPC (new)
--   4. Adds 3 internal RPCs for send-push Edge Function (service_role only)
--
-- Risk: SAFE (additive table + DROP+CREATE RPCs, same signatures)
-- Consumer: packages/hooks/src/use-notifications.ts
-- ============================================================

-- ============================================================
-- 1. Table: push_tokens
-- ============================================================
CREATE TABLE public.push_tokens (
  id             uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid          NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token          text          NOT NULL,
  platform       text          NOT NULL CHECK (platform IN ('ios', 'android')),
  device_id      text,
  last_seen_at   timestamptz   NOT NULL DEFAULT now(),
  created_at     timestamptz   NOT NULL DEFAULT now(),
  updated_at     timestamptz   NOT NULL DEFAULT now(),
  UNIQUE (user_id, token)
);

COMMENT ON TABLE public.push_tokens IS
  'Device push tokens per user. Upserted by register_push_token RPC on app foreground.';
COMMENT ON COLUMN public.push_tokens.token IS
  'Expo push token or native APNs/FCM token.';
COMMENT ON COLUMN public.push_tokens.platform IS
  'ios or android — determines push provider routing.';
COMMENT ON COLUMN public.push_tokens.device_id IS
  'Optional device identifier for multi-device management.';
COMMENT ON COLUMN public.push_tokens.last_seen_at IS
  'Updated on every register_push_token call. Used to prune stale tokens.';

-- Indexes
CREATE INDEX idx_push_tokens_user_id ON public.push_tokens (user_id);
CREATE INDEX idx_push_tokens_token   ON public.push_tokens (token);

-- Auto-update updated_at (reuses existing set_updated_at() from 20260315032118_audit_triggers.sql)
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.push_tokens
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- 2. RLS: push_tokens
-- INSERT/UPDATE parity: both enforce user_id = auth.uid().
-- service_role bypasses RLS natively (no explicit policy needed).
-- Uses (SELECT auth.uid()) subquery per rls_select_auth_uid_wrap standard.
-- ============================================================
ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY push_tokens_select_own ON public.push_tokens
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY push_tokens_insert_own ON public.push_tokens
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY push_tokens_update_own ON public.push_tokens
  FOR UPDATE TO authenticated
  USING  (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY push_tokens_delete_own ON public.push_tokens
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- ============================================================
-- 3. RPCs — replace existing notification RPCs with SECURITY DEFINER
-- versions that:
--   a) Use (SELECT auth.uid()) per rls_select_auth_uid_wrap standard
--   b) Match the hook contract for return shapes
--   c) Use SECURITY DEFINER so callers never need direct table access
-- ============================================================

-- ----------------------------------------------------------
-- 4.1 get_my_notifications — replace with SECURITY DEFINER
-- Envelope: flat { data, total, page, page_size, total_pages }
-- (same as the INVOKER version from 20260403193625, just promoted)
-- ----------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_my_notifications(int, int);

CREATE OR REPLACE FUNCTION public.get_my_notifications(
  p_page      int DEFAULT 1,
  p_page_size int DEFAULT 20
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id     uuid;
  v_offset      int;
  v_total       bigint;
  v_total_pages int;
  v_rows        json;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  p_page      := GREATEST(1, p_page);
  p_page_size := GREATEST(1, LEAST(100, p_page_size));
  v_offset    := (p_page - 1) * p_page_size;

  SELECT count(*)
    INTO v_total
    FROM public.notifications
   WHERE user_id = v_user_id;

  v_total_pages := GREATEST(1, ceil(v_total::numeric / p_page_size)::int);

  SELECT coalesce(
    json_agg(row_to_json(t) ORDER BY t.created_at DESC),
    '[]'::json
  )
  INTO v_rows
  FROM (
    SELECT id,
           title,
           body,
           type,
           is_read,
           read_at,
           metadata,
           created_at
      FROM public.notifications
     WHERE user_id = v_user_id
     ORDER BY created_at DESC
     LIMIT p_page_size
    OFFSET v_offset
  ) t;

  -- Flat envelope — hook reads data/total/page/page_size/total_pages as top-level keys.
  RETURN json_build_object(
    'data',        v_rows,
    'total',       v_total,
    'page',        p_page,
    'page_size',   p_page_size,
    'total_pages', v_total_pages
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_notifications(int, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_notifications(int, int) TO authenticated;

COMMENT ON FUNCTION public.get_my_notifications(int, int) IS
  'Paginated notification inbox. Flat envelope {data,total,page,page_size,total_pages}. Consumer: packages/hooks/src/use-notifications.ts';

-- ----------------------------------------------------------
-- 4.2 get_unread_notification_count — SECURITY DEFINER, scalar bigint
-- ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_unread_notification_count()
RETURNS bigint
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RETURN 0;
  END IF;

  RETURN (
    SELECT count(*)
      FROM public.notifications
     WHERE user_id = v_user_id
       AND is_read = false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_unread_notification_count() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_unread_notification_count() TO authenticated;

COMMENT ON FUNCTION public.get_unread_notification_count() IS
  'Scalar bigint unread count for calling user. Consumer: packages/hooks/src/use-notifications.ts';

-- ----------------------------------------------------------
-- 4.3 mark_notification_read — SECURITY DEFINER, json envelope, idempotent
-- Must DROP because return type changes (void -> json)
-- ----------------------------------------------------------
DROP FUNCTION IF EXISTS public.mark_notification_read(bigint);

CREATE OR REPLACE FUNCTION public.mark_notification_read(
  p_notification_id bigint
)
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  UPDATE public.notifications
     SET is_read  = true,
         read_at  = now()
   WHERE id       = p_notification_id
     AND user_id  = v_user_id
     AND is_read  = false;
  -- Idempotent: no error if already read or owned by another user
  -- (not leaking existence of other users' rows via error message)

  RETURN json_build_object(
    'data',  json_build_object('id', p_notification_id),
    'error', null
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mark_notification_read(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_notification_read(bigint) TO authenticated;

COMMENT ON FUNCTION public.mark_notification_read(bigint) IS
  'Mark a single notification as read. Owner-bound, idempotent. Consumer: packages/hooks/src/use-notifications.ts';

-- ----------------------------------------------------------
-- 4.4 mark_all_notifications_read — SECURITY DEFINER, json envelope
-- Must DROP because return type changes (void -> json)
-- ----------------------------------------------------------
DROP FUNCTION IF EXISTS public.mark_all_notifications_read();

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id   uuid;
  v_row_count int;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  UPDATE public.notifications
     SET is_read  = true,
         read_at  = now()
   WHERE user_id  = v_user_id
     AND is_read  = false;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;

  RETURN json_build_object(
    'data',  json_build_object('updated', v_row_count),
    'error', null
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mark_all_notifications_read() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read() TO authenticated;

COMMENT ON FUNCTION public.mark_all_notifications_read() IS
  'Bulk mark all unread notifications read. Consumer: packages/hooks/src/use-notifications.ts';

-- ============================================================
-- 5. register_push_token — new RPC
-- Upserts the calling user's device token.
-- Returns: { data: { id }, error: null }
-- ============================================================
CREATE OR REPLACE FUNCTION public.register_push_token(
  p_token      text,
  p_platform   text,
  p_device_id  text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_id      uuid;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF p_platform NOT IN ('ios', 'android') THEN
    RAISE EXCEPTION 'Invalid platform: must be ios or android' USING ERRCODE = '22023';
  END IF;

  IF p_token IS NULL OR trim(p_token) = '' THEN
    RAISE EXCEPTION 'Token must not be empty' USING ERRCODE = '22023';
  END IF;

  IF length(p_token) > 512 THEN
    RAISE EXCEPTION 'Token exceeds maximum length (512)' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.push_tokens (user_id, token, platform, device_id, last_seen_at, updated_at)
  VALUES (v_user_id, p_token, p_platform, p_device_id, now(), now())
  ON CONFLICT (user_id, token) DO UPDATE
    SET platform     = EXCLUDED.platform,
        device_id    = EXCLUDED.device_id,
        last_seen_at = now(),
        updated_at   = now()
  RETURNING id INTO v_id;

  -- Prune: keep only the 10 most recent tokens per user
  DELETE FROM public.push_tokens
   WHERE user_id = v_user_id
     AND id NOT IN (
       SELECT pt.id FROM public.push_tokens pt
        WHERE pt.user_id = v_user_id
        ORDER BY pt.last_seen_at DESC
        LIMIT 10
     );

  RETURN json_build_object('data', json_build_object('id', v_id), 'error', null);
END;
$$;

REVOKE ALL ON FUNCTION public.register_push_token(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_push_token(text, text, text) TO authenticated;

COMMENT ON FUNCTION public.register_push_token(text, text, text) IS
  'Upsert a device push token for the calling user. Consumer: packages/hooks/src/use-notifications.ts';

-- ============================================================
-- 4. Internal RPCs for send-push Edge Function (service_role only)
-- These are NOT called by the mobile hooks; only by the Edge Function
-- via service-role client (bypasses RLS).
-- ============================================================

-- ----------------------------------------------------------
-- 4.1 bulk_insert_notifications — batch insert, returns json array of {user_id, id}
-- ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bulk_insert_notifications(
  p_rows jsonb
)
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_result json;
BEGIN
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

REVOKE ALL ON FUNCTION public.bulk_insert_notifications(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bulk_insert_notifications(jsonb) TO service_role;

COMMENT ON FUNCTION public.bulk_insert_notifications(jsonb) IS
  'Batch insert notifications. Internal: called by send-push Edge Function only.';

-- ----------------------------------------------------------
-- 4.2 get_push_tokens_for_users — returns tokens for a list of user IDs
-- ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_push_tokens_for_users(
  p_user_ids uuid[]
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_result json;
BEGIN
  SELECT coalesce(
    json_agg(json_build_object(
      'user_id', pt.user_id,
      'token', pt.token,
      'platform', pt.platform
    )),
    '[]'::json
  ) INTO v_result
  FROM public.push_tokens pt
  WHERE pt.user_id = ANY(p_user_ids);

  RETURN json_build_object('data', v_result, 'error', null);
END;
$$;

REVOKE ALL ON FUNCTION public.get_push_tokens_for_users(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_push_tokens_for_users(uuid[]) TO service_role;

COMMENT ON FUNCTION public.get_push_tokens_for_users(uuid[]) IS
  'Fetch push tokens for given user IDs. Internal: called by send-push Edge Function only.';

-- ----------------------------------------------------------
-- 4.3 delete_stale_push_tokens — scoped delete by (user_id, token) pairs
-- ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_stale_push_tokens(
  p_pairs jsonb
)
RETURNS int
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_deleted int;
BEGIN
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

REVOKE ALL ON FUNCTION public.delete_stale_push_tokens(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_stale_push_tokens(jsonb) TO service_role;

COMMENT ON FUNCTION public.delete_stale_push_tokens(jsonb) IS
  'Delete stale push tokens by (user_id, token) pairs. Internal: called by send-push Edge Function only.';

-- ============================================================
-- Drop statements (rollback reference; manual only)
-- ============================================================
-- DROP FUNCTION IF EXISTS public.delete_stale_push_tokens(jsonb);
-- DROP FUNCTION IF EXISTS public.get_push_tokens_for_users(uuid[]);
-- DROP FUNCTION IF EXISTS public.bulk_insert_notifications(jsonb);
-- DROP FUNCTION IF EXISTS public.register_push_token(text, text, text);
-- DROP FUNCTION IF EXISTS public.mark_all_notifications_read();
-- DROP FUNCTION IF EXISTS public.mark_notification_read(bigint);
-- DROP FUNCTION IF EXISTS public.get_unread_notification_count();
-- DROP FUNCTION IF EXISTS public.get_my_notifications(int, int);
-- DROP TRIGGER IF EXISTS set_updated_at ON public.push_tokens;
-- DROP TABLE IF EXISTS public.push_tokens;
