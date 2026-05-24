-- Enable pg_cron for scheduled jobs (T3-3 + future template needs).
-- pg_cron must be installed in pg_catalog schema per Supabase guidance.
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

-- Direction A only: soft-delete orphan user_files rows where the upload was
-- never confirmed (is_confirmed=false) and is >24 hours old.
-- NEVER deletes storage.objects (avatars + other buckets must not be touched).
-- Soft-delete via UPDATE deleted_at; janitor pass once daily at 03:00 UTC.
CREATE OR REPLACE FUNCTION public.cleanup_orphan_user_files()
  RETURNS TABLE(deleted_count int)
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
AS $$
DECLARE
  v_count int;
BEGIN
  WITH deleted AS (
    UPDATE public.user_files uf
       SET deleted_at = pg_catalog.now(),
           deleted_by = NULL
     WHERE uf.deleted_at IS NULL
       AND uf.is_confirmed = false
       AND uf.created_at < pg_catalog.now() - INTERVAL '24 hours'
    RETURNING uf.id
  )
  SELECT pg_catalog.count(*) INTO v_count FROM deleted;
  RETURN QUERY SELECT v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_orphan_user_files() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_orphan_user_files() TO postgres, service_role;
COMMENT ON FUNCTION public.cleanup_orphan_user_files() IS 'Janitor: soft-deletes orphan user_files rows (is_confirmed=false, >24h old). Direction A only: NEVER touches storage.objects. T3-3.';

-- Schedule daily at 03:00 UTC (runs after low-traffic window).
SELECT cron.schedule(
  'cleanup_orphan_user_files',
  '0 3 * * *',
  $$SELECT public.cleanup_orphan_user_files();$$
);
