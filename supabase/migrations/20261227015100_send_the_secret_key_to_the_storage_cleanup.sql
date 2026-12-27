-- replaces cleanup_orphan_user_files from 20261222192234_remove_leftover_uploads.sql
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
      FROM vault.decrypted_secrets WHERE name = 'secret_key';

    IF v_project_url IS NULL OR v_key IS NULL THEN
      PERFORM public.log_event(
        'error',
        'cleanup_orphan_user_files',
        'Leftover uploads stay in storage: the Vault secrets project_url and secret_key are missing'
      );
    ELSE
      PERFORM net.http_post(
        url := v_project_url || '/functions/v1/storage-remove-leftovers',
        headers := pg_catalog.jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', v_key
        ),
        timeout_milliseconds := 60000
      );
    END IF;
  END IF;

  RETURN QUERY SELECT v_count;
END;
$function$;
