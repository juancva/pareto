CREATE TABLE private.edge_function_calls (
  request_id bigint      PRIMARY KEY,
  name       text        NOT NULL,
  called_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private.edge_function_calls ENABLE ROW LEVEL SECURITY;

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

CREATE TABLE private.sent_alerts (
  key     text        PRIMARY KEY,
  sent_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private.sent_alerts ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION private.report_failure(p_source text, p_message text, p_cause text, p_context jsonb DEFAULT '{}')
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_key text := p_source || ': ' || p_message;
BEGIN
  RAISE WARNING '% (%) %', v_key, p_cause, p_context;

  IF NOT pg_try_advisory_xact_lock(hashtextextended('alert ' || v_key, 0)) THEN
    RETURN false;
  END IF;

  INSERT INTO private.sent_alerts AS earlier (key) VALUES (v_key)
  ON CONFLICT (key) DO UPDATE SET sent_at = now()
  WHERE earlier.sent_at <= now() - interval '1 minute';
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  PERFORM private.call_edge_function('send-security-notice', jsonb_build_object('failure', jsonb_build_object(
    'source', left(p_source, 100), 'message', left(p_message, 300), 'cause', left(p_cause, 50)
  )));
  RETURN true;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Nobody was told of a failure (%): % %', v_key, SQLSTATE, SQLERRM;
  RETURN false;
END;
$$;

CREATE FUNCTION private.report_background_failures()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_call record;
  v_job  record;
BEGIN
  FOR v_call IN
    WITH finished AS (
      DELETE FROM private.edge_function_calls
      WHERE called_at < now() - interval '2 minutes'
      RETURNING request_id, name, called_at
    )
    SELECT finished.name, finished.called_at, answer.status_code, answer.error_msg AS error
    FROM finished
    LEFT JOIN net._http_response answer ON answer.id = finished.request_id
    WHERE answer.status_code IS NULL OR answer.status_code NOT BETWEEN 200 AND 299
  LOOP
    IF v_call.name = 'send-security-notice' THEN
      RAISE WARNING 'Nobody was told of a failure, because send-security-notice failed: %', to_jsonb(v_call);
    ELSE
      PERFORM private.report_failure(
        'background.edge_function', 'The database called ' || v_call.name || ' and it failed',
        COALESCE(v_call.status_code::text, 'no answer'), to_jsonb(v_call)
      );
    END IF;
  END LOOP;

  FOR v_job IN
    SELECT COALESCE(job.jobname, run.command) AS name,
      array_agg('cron:' || run.runid) AS keys,
      jsonb_agg(jsonb_build_object('run_id', run.runid, 'error', run.return_message)) AS runs
    FROM cron.job_run_details run
    LEFT JOIN cron.job job ON job.jobid = run.jobid
    WHERE run.status = 'failed'
      AND COALESCE(run.start_time, now()) > now() - interval '1 day'
      AND NOT EXISTS (SELECT 1 FROM private.sent_alerts sent WHERE sent.key = 'cron:' || run.runid)
    GROUP BY 1
  LOOP
    IF private.report_failure(
      'background.cron', 'The scheduled job ' || v_job.name || ' failed', 'job failed',
      jsonb_build_object('runs', v_job.runs)
    ) THEN
      INSERT INTO private.sent_alerts (key) SELECT unnest(v_job.keys) ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;
END;
$$;
