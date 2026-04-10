-- Fix search_path on functions that were missing pg_temp.
-- pg_temp must come first to prevent temporary table name hijacking.

-- 1. broadcast_app_settings_change: hardened to empty search_path (realtime.send is already schema-qualified)
ALTER FUNCTION public.broadcast_app_settings_change()
  SET search_path = '';

-- 2-5. Notification RPCs: were SET search_path = pg_catalog, public (missing pg_temp)
ALTER FUNCTION public.get_my_notifications(integer, integer)
  SET search_path = pg_temp, pg_catalog, public;

ALTER FUNCTION public.mark_notification_read(bigint)
  SET search_path = pg_temp, pg_catalog, public;

ALTER FUNCTION public.mark_all_notifications_read()
  SET search_path = pg_temp, pg_catalog, public;

ALTER FUNCTION public.get_unread_notification_count()
  SET search_path = pg_temp, pg_catalog, public;
