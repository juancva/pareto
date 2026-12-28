-- replaces is_last_active_admin from 20261227035001_resolve_the_app_actor.sql
CREATE OR REPLACE FUNCTION public.is_last_active_admin(p_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_admins uuid[];
BEGIN
  IF NOT public.is_active_admin(p_user_id) THEN
    RETURN false;
  END IF;

  PERFORM id FROM public.profiles
  WHERE app_role = 'admin' AND is_active AND deleted_at IS NULL
  ORDER BY id
  FOR UPDATE;

  SELECT array_agg(id) INTO v_admins
  FROM public.profiles
  WHERE app_role = 'admin' AND is_active AND deleted_at IS NULL
    AND identity_private.usable_supabase_subject(id) IS NOT NULL;

  RETURN v_admins IS NOT DISTINCT FROM ARRAY[p_user_id];
END;
$function$;
