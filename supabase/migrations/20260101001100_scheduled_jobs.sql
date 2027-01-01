CREATE FUNCTION private.purge_expired_rows()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM private.report_background_failures();

  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.system_logs WHERE created_at < now() - interval '90 days';
  DELETE FROM public.email_logs WHERE created_at < now() - interval '180 days';
  DELETE FROM public.email_events WHERE created_at < now() - interval '180 days';
  DELETE FROM public.organization_invitations
  WHERE LEAST(accepted_at, revoked_at, expires_at) < now() - interval '90 days';
  DELETE FROM public.app_invitations
  WHERE LEAST(accepted_at, revoked_at, expires_at) < now() - interval '90 days';
  DELETE FROM public.sign_up_codes WHERE created_at < now() - interval '1 hour';
  DELETE FROM cron.job_run_details
  WHERE status IN ('succeeded', 'failed')
    AND COALESCE(end_time, start_time, '-infinity') < now() - interval '90 days';
END;
$$;

SELECT cron.schedule('purge-expired-rows', '5 3 * * *', 'SELECT private.purge_expired_rows()');
SELECT cron.schedule('cleanup-orphan-user-files', '50 3 * * *', 'SELECT private.cleanup_orphan_user_files()');
SELECT cron.schedule('report-background-failures', '*/10 * * * *', 'SELECT private.report_background_failures()');
