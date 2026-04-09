-- ============================================================
-- Push Notifications: push_tokens table + RPC upgrades
-- Phase 6A (Wave 3): Push token registry + SECURITY DEFINER RPCs
-- that match the use-notifications hook contract exactly.
--
-- Context: The notifications table and its RPCs were created in
-- 20260329034049_notifications.sql and aligned in
-- 20260403193625_align_notifications_rpc_response_envelope.sql.
-- This migration:
--   1. Adds notification_type enum (for future migration of type col)
--   2. Adds push_tokens table (new)
--   3. Replaces get_my_notifications, get_unread_notification_count,
--      mark_notification_read, mark_all_notifications_read with
--      SECURITY DEFINER versions + correct auth guards
--   4. Adds register_push_token RPC (new)
--
-- Risk: SAFE (additive table + DROP+CREATE RPCs, same signatures)
-- Consumer: packages/hooks/src/use-notifications.ts
-- ============================================================

-- ============================================================
-- 1. notification_type enum
-- The notifications.type column currently uses text + CHECK.
-- We add the enum here for use by send-push edge function and
-- future schema alignment.
-- ============================================================
CREATE TYPE public.notification_type AS ENUM (
  'info',
  'success',
  'warning',
  'error',
  'system'
);

COMMENT ON TYPE public.notification_type IS
  'Notification severity/category. Mirrors the CHECK constraint on notifications.type.';

-- ============================================================
-- 2. Table: push_tokens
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
-- 3. RLS: push_tokens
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
-- 4. RPCs — replace existing notification RPCs with SECURITY DEFINER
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

  INSERT INTO public.push_tokens (user_id, token, platform, device_id, last_seen_at, updated_at)
  VALUES (v_user_id, p_token, p_platform, p_device_id, now(), now())
  ON CONFLICT (user_id, token) DO UPDATE
    SET platform     = EXCLUDED.platform,
        device_id    = EXCLUDED.device_id,
        last_seen_at = now(),
        updated_at   = now()
  RETURNING id INTO v_id;

  RETURN json_build_object('data', json_build_object('id', v_id), 'error', null);
END;
$$;

GRANT EXECUTE ON FUNCTION public.register_push_token(text, text, text) TO authenticated;

COMMENT ON FUNCTION public.register_push_token(text, text, text) IS
  'Upsert a device push token for the calling user. Consumer: packages/hooks/src/use-notifications.ts';

-- ============================================================
-- Drop statements (rollback reference — manual only)
-- ============================================================
-- DROP TRIGGER IF EXISTS set_updated_at ON public.push_tokens;
-- DROP TABLE IF EXISTS public.push_tokens;
-- DROP TYPE IF EXISTS public.notification_type;
-- DROP FUNCTION IF EXISTS public.register_push_token(text, text, text);
-- DROP FUNCTION IF EXISTS public.mark_all_notifications_read();
-- DROP FUNCTION IF EXISTS public.mark_notification_read(bigint);
-- DROP FUNCTION IF EXISTS public.get_unread_notification_count();
-- DROP FUNCTION IF EXISTS public.get_my_notifications(int, int);
