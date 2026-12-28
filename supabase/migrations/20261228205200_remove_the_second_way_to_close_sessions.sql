-- replaces touch_user_activity from 20261227035001_resolve_the_app_actor.sql
CREATE OR REPLACE FUNCTION public.touch_user_activity()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := public.get_my_actor_id();
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.user_activity (user_id, last_active_at)
  VALUES (v_uid, now())
  ON CONFLICT (user_id) DO UPDATE
    SET last_active_at = now()
    WHERE public.user_activity.last_active_at < now() - interval '1 minute';
END;
$function$;

DROP FUNCTION public.close_user_sessions(uuid);

ALTER FUNCTION public.set_audit_user() SET search_path = '';
ALTER FUNCTION public.set_updated_at() SET search_path = '';
