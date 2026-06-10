-- Notification read analytics (P1 logging batch, task C3 -- roadmap
-- "Notifications" row: "Remaining: logAnalytics() on notification events")
--
-- Why at the RPC layer: mark-read fires from CLIENT hooks
-- (packages/hooks/src/use-notifications.ts) and log_analytics_event is
-- service_role-only since the post-squash hardening, so these two RPCs --
-- already SECURITY DEFINER, owner postgres -- are the only server-side seam
-- that observes the action. The sibling lifecycle event (notification.created)
-- is emitted at the server-utility layer instead
-- (apps/web/lib/notifications/index.ts via logAnalytics()), each at its
-- natural boundary.
--
-- Event naming follows the dotted entity.verb convention
-- (apps/web/lib/audit/types.ts: user.deactivated, setting.updated):
--   notification.read      {notification_id}
--   notification.read_all  {count}
--
-- Behavior guarantees:
--   - Events are emitted ONLY when the UPDATE changed rows (the RPCs are
--     idempotent; re-marking an already-read notification emits nothing).
--   - The INSERT is wrapped in its own EXCEPTION block (subtransaction):
--     an analytics failure can never roll back the mark-read mutation
--     (outhouse principle -- logging must never crash app flow).
--   - Direct INSERT into analytics_events (not log_analytics_event()): that
--     fn's assert_internal_role gate rejects authenticated-context callers,
--     and the postgres owner already bypasses the table REVOKE + FORCE RLS.
--     The append-only trigger only blocks UPDATE/DELETE, so inserts pass.

CREATE OR REPLACE FUNCTION "public"."mark_notification_read"("p_notification_id" bigint) RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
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
   WHERE id       = p_notification_id
     AND user_id  = v_user_id
     AND is_read  = false;
  -- Idempotent: no error if already read or owned by another user
  -- (not leaking existence of other users' rows via error message)

  GET DIAGNOSTICS v_row_count = ROW_COUNT;

  -- Analytics: only when the row actually transitioned to read.
  IF v_row_count = 1 THEN
    BEGIN
      INSERT INTO public.analytics_events (user_id, event_name, properties)
      VALUES (v_user_id, 'notification.read',
              jsonb_build_object('notification_id', p_notification_id));
    EXCEPTION WHEN OTHERS THEN
      NULL; -- analytics must never break the mutation (outhouse principle)
    END;
  END IF;

  RETURN json_build_object(
    'data',  json_build_object('id', p_notification_id),
    'error', null
  );
END;
$$;

COMMENT ON FUNCTION "public"."mark_notification_read"("p_notification_id" bigint) IS
'Mark a single notification as read. Owner-bound, idempotent. Emits analytics_events notification.read (exception-guarded, only on actual transition). Consumer: packages/hooks/src/use-notifications.ts';


CREATE OR REPLACE FUNCTION "public"."mark_all_notifications_read"() RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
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

  -- Analytics: one event per bulk action (count carries the volume), only
  -- when something actually transitioned.
  IF v_row_count > 0 THEN
    BEGIN
      INSERT INTO public.analytics_events (user_id, event_name, properties)
      VALUES (v_user_id, 'notification.read_all',
              jsonb_build_object('count', v_row_count));
    EXCEPTION WHEN OTHERS THEN
      NULL; -- analytics must never break the mutation (outhouse principle)
    END;
  END IF;

  RETURN json_build_object(
    'data',  json_build_object('updated', v_row_count),
    'error', null
  );
END;
$$;

COMMENT ON FUNCTION "public"."mark_all_notifications_read"() IS
'Bulk mark all unread notifications read. Emits analytics_events notification.read_all with {count} (exception-guarded, only when rows changed). Consumer: packages/hooks/src/use-notifications.ts';
