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
