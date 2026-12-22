-- The 2026-06-12 squash dropped this job (pg_dump omits cron.job rows).
-- It hides upload rows never confirmed within 24 hours; it does not delete Storage objects.
-- Idempotent, so a squash to main can re-apply this file as is.

DO $$
BEGIN
  IF to_regnamespace('cron') IS NULL THEN
    RAISE NOTICE 'pg_cron is not installed: upload cleanup is NOT scheduled.';
    RETURN;
  END IF;

  -- cron.schedule with an existing job name replaces that job.
  PERFORM cron.schedule('cleanup-orphan-user-files', '50 3 * * *', 'SELECT public.cleanup_orphan_user_files()');
END $$;
