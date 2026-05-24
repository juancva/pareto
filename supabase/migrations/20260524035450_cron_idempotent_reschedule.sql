-- Pass-2 hardening: make cron schedule idempotent + log execution outcome.
--
-- The prior migration (20260524032255_orphan_user_files_cleanup.sql) calls
--   SELECT cron.schedule('cleanup_orphan_user_files', '0 3 * * *', ...);
-- pg_cron is idempotent by name (re-running upserts), so first install is fine.
-- BUT if a future migration renames the job without dropping the prior schedule,
-- both jobs run silently. Add an explicit unschedule-before-schedule pattern.
--
-- Also: wrap the cleanup function call in a logging step so forks can see how
-- many rows were soft-deleted each night via system_logs.

-- 1. Idempotent re-schedule: drop prior job (if any) then re-create.
DO $$ BEGIN
  PERFORM cron.unschedule('cleanup_orphan_user_files');
EXCEPTION WHEN OTHERS THEN
  -- Job did not exist; safe to ignore.
  NULL;
END $$;

-- 2. Re-schedule with logging wrapper (captures deleted_count into system_logs).
SELECT cron.schedule(
  'cleanup_orphan_user_files',
  '0 3 * * *',
  $$
  DO $body$
  DECLARE
    v_deleted int;
  BEGIN
    SELECT deleted_count INTO v_deleted FROM public.cleanup_orphan_user_files();
    PERFORM public.log_event(
      p_level => 'info',
      p_source => 'cron:cleanup_orphan_user_files',
      p_message => 'janitor pass complete',
      p_context => jsonb_build_object('deleted_count', v_deleted)
    );
  EXCEPTION WHEN OTHERS THEN
    PERFORM public.log_event(
      p_level => 'error',
      p_source => 'cron:cleanup_orphan_user_files',
      p_message => 'janitor pass failed',
      p_context => jsonb_build_object('error', SQLERRM, 'sqlstate', SQLSTATE)
    );
  END;
  $body$;
  $$
);

-- 3. Document for forks: pg_cron extension may need adjustment in Supabase Cloud.
COMMENT ON EXTENSION pg_cron IS 'Local Supabase installs with WITH SCHEMA pg_catalog. If migrating this baseline to Supabase Cloud and pg_cron is not enabled by default, enable it from the Dashboard (Database > Extensions) before running this migration. Some Cloud projects require WITH SCHEMA extensions instead; in that case drop+recreate the extension before this migration runs.';
