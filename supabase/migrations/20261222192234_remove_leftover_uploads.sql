CREATE FUNCTION public.get_leftover_uploads()
 RETURNS TABLE(bucket text, storage_path text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  RETURN QUERY
  SELECT f.bucket, f.storage_path
  FROM public.user_files f
  JOIN storage.objects o ON o.bucket_id = f.bucket AND o.name = f.storage_path
  WHERE f.deleted_at IS NOT NULL
  ORDER BY f.deleted_at
  LIMIT 1000;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_leftover_uploads() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_leftover_uploads() TO service_role;

COMMENT ON FUNCTION public.get_leftover_uploads() IS 'Objects that storage still holds although their row is deleted: uploads never confirmed, and uploads that arrived after the deletion. One batch of what the Storage API removes per request.';

-- replaces cleanup_orphan_user_files from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.cleanup_orphan_user_files()
 RETURNS TABLE(deleted_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_count       int;
  v_project_url text;
  v_key         text;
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

  IF EXISTS (SELECT 1 FROM public.get_leftover_uploads()) THEN
    SELECT decrypted_secret INTO v_project_url
      FROM vault.decrypted_secrets WHERE name = 'project_url';
    SELECT decrypted_secret INTO v_key
      FROM vault.decrypted_secrets WHERE name = 'service_role_key';

    IF v_project_url IS NULL OR v_key IS NULL THEN
      PERFORM public.log_event(
        'error',
        'cleanup_orphan_user_files',
        'Leftover uploads stay in storage: the Vault secrets project_url and service_role_key are missing'
      );
    ELSE
      PERFORM net.http_post(
        url := v_project_url || '/functions/v1/storage-remove-leftovers',
        headers := pg_catalog.jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || v_key
        ),
        timeout_milliseconds := 60000
      );
    END IF;
  END IF;

  RETURN QUERY SELECT v_count;
END;
$function$;

COMMENT ON FUNCTION public.cleanup_orphan_user_files() IS 'Daily job: deletes the row of an upload that nobody confirmed in 24 hours, then asks the storage-remove-leftovers function to remove the objects of deleted rows, because SQL cannot remove them from storage.';
