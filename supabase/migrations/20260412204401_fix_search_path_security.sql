-- Fix search_path on SECURITY DEFINER functions to prevent temp table hijacking.
-- pg_temp MUST be the first entry so Postgres checks temp objects before public ones,
-- preventing an attacker from shadowing a public function/table with a temp object.
--
-- Functions with search_path = '' (broadcast triggers) are intentionally left unchanged:
-- they use fully-qualified realtime.send() and never reference unqualified public objects.

BEGIN;

-- Functions that had 'public', 'pg_temp' (wrong order: pg_temp must be first)
ALTER FUNCTION public.bulk_insert_notifications(jsonb)
  SET search_path TO 'pg_temp', 'pg_catalog', 'public';

ALTER FUNCTION public.delete_stale_push_tokens(jsonb)
  SET search_path TO 'pg_temp', 'pg_catalog', 'public';

ALTER FUNCTION public.get_my_notifications(integer, integer)
  SET search_path TO 'pg_temp', 'pg_catalog', 'public';

ALTER FUNCTION public.get_push_tokens_for_users(uuid[])
  SET search_path TO 'pg_temp', 'pg_catalog', 'public';

ALTER FUNCTION public.get_unread_notification_count()
  SET search_path TO 'pg_temp', 'pg_catalog', 'public';

ALTER FUNCTION public.mark_all_notifications_read()
  SET search_path TO 'pg_temp', 'pg_catalog', 'public';

ALTER FUNCTION public.mark_notification_read(bigint)
  SET search_path TO 'pg_temp', 'pg_catalog', 'public';

ALTER FUNCTION public.register_push_token(text, text, text)
  SET search_path TO 'pg_temp', 'pg_catalog', 'public';

-- Functions that had 'public' only (missing pg_temp)
ALTER FUNCTION public.get_alert_email()
  SET search_path TO 'pg_temp', 'pg_catalog', 'public';

-- Functions that had 'pg_catalog', 'public' (missing pg_temp)
ALTER FUNCTION public.get_legal_page(text)
  SET search_path TO 'pg_temp', 'pg_catalog', 'public';

COMMIT;
