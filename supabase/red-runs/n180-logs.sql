CREATE OR REPLACE FUNCTION public.log_storage_integration(p_operation text, p_success boolean, p_status_code integer DEFAULT NULL::integer, p_duration_ms integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := public.require_active_user();

  IF p_operation IS NULL OR p_operation NOT IN ('avatar_upload') THEN
    RAISE EXCEPTION 'Invalid storage operation: %', coalesce(p_operation, '<null>')
      USING ERRCODE = '22023';
  END IF;

  IF p_success IS NULL THEN
    RAISE EXCEPTION 'p_success is required' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.integration_logs
    (service, direction, status_code, request_summary, response_summary, duration_ms)
  VALUES (
    'supabase-storage',
    'outbound',
    CASE WHEN p_status_code BETWEEN 100 AND 599 THEN p_status_code ELSE NULL END,
    p_operation || ' uid=' || v_uid::text,
    CASE WHEN p_success THEN 'success' ELSE 'error' END,
    CASE WHEN p_duration_ms BETWEEN 0 AND 600000 THEN p_duration_ms ELSE NULL END
  );
END;
$function$;
