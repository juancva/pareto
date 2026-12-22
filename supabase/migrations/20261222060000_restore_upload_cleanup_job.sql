-- WHY: pg_dump omits cron jobs, so re-apply this file after every squash.
DO $$
BEGIN
  IF to_regnamespace('cron') IS NULL THEN
    RAISE NOTICE 'pg_cron is not installed: upload cleanup is NOT scheduled.';
    RETURN;
  END IF;

  PERFORM cron.schedule('cleanup-orphan-user-files', '50 3 * * *', 'SELECT public.cleanup_orphan_user_files()');
END $$;
