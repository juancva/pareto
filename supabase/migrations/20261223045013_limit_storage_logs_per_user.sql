-- replaces log_storage_integration from 20261222173735_block_writes_from_deactivated_users.sql
CREATE OR REPLACE FUNCTION public.log_storage_integration(p_operation text, p_success boolean, p_status_code integer DEFAULT NULL::integer, p_duration_ms integer DEFAULT NULL::integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('log_storage_integration:' || v_uid::text, 0)
  );

  IF (
    SELECT count(*)
    FROM public.integration_logs il
    WHERE il.service = 'supabase-storage'
      AND il.created_at > now() - INTERVAL '1 minute'
      AND il.request_summary = p_operation || ' uid=' || v_uid::text
  ) >= 10 THEN
    RETURN;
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
$$;

COMMENT ON FUNCTION public.log_storage_integration(text, boolean, integer, integer) IS 'Lets a signed-in, active user log the outcome of an avatar upload, which goes straight to Storage. The outcome is what the browser reports, not proof. The operation comes from a list, the text is written here and the numbers are bounded. Past 10 rows in a minute the same user writes nothing more.';
