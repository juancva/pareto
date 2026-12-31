CREATE TABLE private.edge_function_calls (
  request_id bigint      PRIMARY KEY,
  name       text        NOT NULL,
  called_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private.edge_function_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.edge_function_calls FORCE ROW LEVEL SECURITY;

CREATE FUNCTION private.call_edge_function(p_name text, p_body jsonb DEFAULT '{}')
RETURNS void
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

  INSERT INTO private.edge_function_calls (name, request_id)
  VALUES (p_name, net.http_post(
    url := v_project_url || '/functions/v1/' || p_name,
    headers := pg_catalog.jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_key
    ),
    body := p_body,
    timeout_milliseconds := 60000
  ));
END;
$$;

CREATE FUNCTION private.report_background_failures()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_alert_function constant text := 'send-security-notice';
  v_needs_alert    boolean;
BEGIN
  WITH finished AS (
    DELETE FROM private.edge_function_calls
    WHERE called_at < now() - interval '2 minutes'
    RETURNING request_id, name, called_at
  ),
  failed_calls AS (
    INSERT INTO public.system_logs (level, source, message, context)
    SELECT 'error', 'background.edge_function', 'An Edge Function called by the database failed',
      jsonb_build_object(
        'name', finished.name, 'called_at', finished.called_at,
        'status', answer.status_code, 'error', COALESCE(answer.error_msg, 'no answer')
      )
    FROM finished
    LEFT JOIN net._http_response answer ON answer.id = finished.request_id
    WHERE answer.status_code IS NULL OR answer.status_code NOT BETWEEN 200 AND 299
    RETURNING context->>'name' <> c_alert_function AS needs_alert
  ),
  failed_jobs AS (
    INSERT INTO public.system_logs (level, source, message, context)
    SELECT 'error', 'background.cron', 'A scheduled job failed',
      jsonb_build_object('run_id', run.runid, 'command', run.command, 'error', run.return_message)
    FROM cron.job_run_details run
    WHERE run.status = 'failed'
      AND COALESCE(run.start_time, now()) > now() - interval '1 day'
      AND NOT EXISTS (
        SELECT 1 FROM public.system_logs reported
        WHERE reported.created_at > now() - interval '2 days'
          AND reported.source = 'background.cron'
          AND reported.context->>'run_id' = run.runid::text
      )
    RETURNING true AS needs_alert
  )
  SELECT bool_or(needs_alert) INTO v_needs_alert
  FROM (SELECT needs_alert FROM failed_calls UNION ALL SELECT needs_alert FROM failed_jobs) failures;

  IF v_needs_alert THEN
    BEGIN
      PERFORM private.call_edge_function(c_alert_function, '{"alert": "background_work_failed"}');
    EXCEPTION WHEN OTHERS THEN
      PERFORM private.log_failure(
        'background.alert', 'Nobody was told about a background failure',
        jsonb_build_object('error', SQLSTATE || ' ' || SQLERRM)
      );
    END;
  END IF;
END;
$$;
