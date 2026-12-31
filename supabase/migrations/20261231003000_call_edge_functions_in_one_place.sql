CREATE FUNCTION identity_private.call_edge_function(p_name text, p_body jsonb DEFAULT '{}')
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_project_url text;
  v_key         text;
BEGIN
  SELECT decrypted_secret INTO v_project_url
    FROM vault.decrypted_secrets WHERE name = 'project_url';
  SELECT decrypted_secret INTO v_key
    FROM vault.decrypted_secrets WHERE name = 'secret_key';

  IF v_project_url IS NULL OR v_key IS NULL THEN
    RAISE EXCEPTION 'the Vault secrets project_url and secret_key are missing';
  END IF;

  RETURN net.http_post(
    url := v_project_url || '/functions/v1/' || p_name,
    headers := pg_catalog.jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_key
    ),
    body := p_body,
    timeout_milliseconds := 60000
  );
END;
$$;
COMMENT ON FUNCTION identity_private.call_edge_function(text, jsonb) IS 'Calls an Edge Function with the secret key, once the transaction is saved, and returns the id that its answer will have in net._http_response. It raises an error when it cannot ask, so its caller catches and reports it apart from the change that it follows. No role of the API may run it, or a person could call any function as the server.';

-- replaces cleanup_orphan_user_files from 20260101000800_files.sql
CREATE OR REPLACE FUNCTION public.cleanup_orphan_user_files()
RETURNS TABLE(deleted_count integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_count int;
BEGIN
  WITH deleted AS (
    UPDATE public.user_files uf
       SET deleted_at = pg_catalog.now(),
           deleted_by = NULL
     WHERE uf.deleted_at IS NULL
       AND uf.confirmed_at IS NULL
       AND uf.created_at < pg_catalog.now() - INTERVAL '24 hours'
    RETURNING uf.id
  )
  SELECT pg_catalog.count(*) INTO v_count FROM deleted;

  IF EXISTS (SELECT 1 FROM public.get_leftover_uploads()) THEN
    BEGIN
      PERFORM identity_private.call_edge_function('storage-remove-leftovers');
    EXCEPTION WHEN OTHERS THEN
      PERFORM public.log_event(
        'error',
        'cleanup_orphan_user_files',
        'Leftover uploads stay in storage',
        pg_catalog.jsonb_build_object('error', SQLSTATE || ' ' || SQLERRM)
      );
    END;
  END IF;

  RETURN QUERY SELECT v_count;
END;
$$;
