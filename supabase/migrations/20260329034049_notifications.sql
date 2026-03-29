-- Notifications table, RLS, RPCs, and indexes
-- Purpose: In-app notification system with Realtime support
-- Consumer: lib/hooks/use-notifications.ts, lib/notifications/index.ts

-- =============================================================================
-- Table
-- =============================================================================

CREATE TABLE public.notifications (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title       text NOT NULL,
  body        text,
  type        text NOT NULL DEFAULT 'info',
  is_read     boolean NOT NULL DEFAULT false,
  read_at     timestamptz,
  metadata    jsonb DEFAULT '{}',
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  created_by  uuid REFERENCES auth.users(id),
  updated_by  uuid REFERENCES auth.users(id)
);

COMMENT ON TABLE public.notifications IS 'In-app notifications per user. Types: info, success, warning, error, system.';
COMMENT ON COLUMN public.notifications.type IS 'Notification category: info, success, warning, error, system.';
COMMENT ON COLUMN public.notifications.metadata IS 'Arbitrary JSON payload for notification-specific data (link, entity_id, etc).';

-- =============================================================================
-- Indexes
-- =============================================================================

CREATE INDEX idx_notifications_user_unread
  ON public.notifications(user_id, is_read) WHERE is_read = false;

CREATE INDEX idx_notifications_user_created
  ON public.notifications(user_id, created_at DESC);

-- =============================================================================
-- Audit trigger (reuses existing set_updated_at function)
-- =============================================================================

CREATE TRIGGER set_notifications_updated_at
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- RLS
-- =============================================================================

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;

CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR (SELECT public.is_admin()));

-- No INSERT/UPDATE/DELETE policies for authenticated users.
-- Writes go through RPCs (SECURITY INVOKER checks auth.uid()) or service_role (server-side).

-- =============================================================================
-- Realtime (enable for postgres_changes subscriptions)
-- =============================================================================

ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- =============================================================================
-- RPCs
-- =============================================================================

-- 1. get_my_notifications: paginated list for the current user
CREATE OR REPLACE FUNCTION public.get_my_notifications(
  p_page int DEFAULT 1,
  p_page_size int DEFAULT 20
)
RETURNS TABLE(
  id bigint,
  title text,
  body text,
  type text,
  is_read boolean,
  read_at timestamptz,
  metadata jsonb,
  created_at timestamptz,
  total_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_offset int;
BEGIN
  IF p_page < 1 THEN
    RAISE EXCEPTION 'p_page must be >= 1' USING ERRCODE = '22023';
  END IF;
  IF p_page_size < 1 OR p_page_size > 100 THEN
    RAISE EXCEPTION 'p_page_size must be between 1 and 100' USING ERRCODE = '22023';
  END IF;

  v_offset := (p_page - 1) * p_page_size;

  RETURN QUERY
    SELECT
      n.id,
      n.title,
      n.body,
      n.type,
      n.is_read,
      n.read_at,
      n.metadata,
      n.created_at,
      count(*) OVER () AS total_count
    FROM public.notifications n
    WHERE n.user_id = auth.uid()
    ORDER BY n.created_at DESC
    LIMIT p_page_size
    OFFSET v_offset;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_notifications TO authenticated;
COMMENT ON FUNCTION public.get_my_notifications IS
  'Returns paginated notifications for the current user. Consumer: lib/hooks/use-notifications.ts';


-- 2. mark_notification_read: mark a single notification as read
CREATE OR REPLACE FUNCTION public.mark_notification_read(
  p_notification_id bigint
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  UPDATE public.notifications
  SET is_read = true,
      read_at = now(),
      updated_by = auth.uid()
  WHERE id = p_notification_id
    AND user_id = auth.uid()
    AND is_read = false;
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_notification_read TO authenticated;
COMMENT ON FUNCTION public.mark_notification_read IS
  'Marks a single notification as read for the current user. Consumer: lib/hooks/use-notifications.ts';


-- 3. mark_all_notifications_read: mark all unread as read
CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  UPDATE public.notifications
  SET is_read = true,
      read_at = now(),
      updated_by = auth.uid()
  WHERE user_id = auth.uid()
    AND is_read = false;
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read TO authenticated;
COMMENT ON FUNCTION public.mark_all_notifications_read IS
  'Marks all unread notifications as read for the current user. Consumer: lib/hooks/use-notifications.ts';


-- 4. get_unread_notification_count: count of unread notifications
CREATE OR REPLACE FUNCTION public.get_unread_notification_count()
RETURNS bigint
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_count bigint;
BEGIN
  SELECT count(*)
  INTO v_count
  FROM public.notifications
  WHERE user_id = auth.uid()
    AND is_read = false;

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_unread_notification_count TO authenticated;
COMMENT ON FUNCTION public.get_unread_notification_count IS
  'Returns count of unread notifications for the current user. Consumer: lib/hooks/use-notifications.ts';
