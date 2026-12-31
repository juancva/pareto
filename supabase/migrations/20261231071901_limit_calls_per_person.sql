CREATE SCHEMA api_gate;
GRANT USAGE ON SCHEMA api_gate TO anon, authenticated, service_role;

CREATE UNLOGGED TABLE api_gate.write_counts (
  subject           text        PRIMARY KEY,
  minute_started_at timestamptz NOT NULL,
  writes_in_minute  integer     NOT NULL,
  hour_started_at   timestamptz NOT NULL,
  writes_in_hour    integer     NOT NULL
);
COMMENT ON TABLE api_gate.write_counts IS 'The writes of each person in their current minute and hour. The subject is the sub of the token, as text and without a reference, because another login provider may not use uuids. No role of the API can read it: only limit_calls uses it. It is unlogged because losing the counts only gives everyone a new minute and a new hour.';

ALTER TABLE api_gate.write_counts ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_gate.write_counts FORCE ROW LEVEL SECURITY;

CREATE FUNCTION api_gate.limit_calls()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  c_calls_at_once     constant integer := 8;
  c_writes_per_minute constant integer := 100;
  c_writes_per_hour   constant integer := 1000;
  v_subject         text := NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub';
  v_has_slot        boolean := false;
  v_seconds_to_wait integer;
BEGIN
  IF v_subject IS NULL THEN
    RETURN;
  END IF;

  FOR v_slot IN 1..c_calls_at_once LOOP
    v_has_slot := pg_try_advisory_xact_lock(hashtextextended('api_call:' || v_subject, v_slot));
    EXIT WHEN v_has_slot;
  END LOOP;

  IF NOT v_has_slot THEN
    v_seconds_to_wait := 1;
  ELSIF current_setting('transaction_read_only') = 'off' THEN
    INSERT INTO api_gate.write_counts AS counted
      (subject, minute_started_at, writes_in_minute, hour_started_at, writes_in_hour)
    VALUES (v_subject, now(), 1, now(), 1)
    ON CONFLICT (subject) DO UPDATE SET
      minute_started_at = CASE WHEN counted.minute_started_at <= now() - interval '1 minute' THEN now() ELSE counted.minute_started_at END,
      writes_in_minute  = CASE WHEN counted.minute_started_at <= now() - interval '1 minute' THEN 1 ELSE counted.writes_in_minute + 1 END,
      hour_started_at   = CASE WHEN counted.hour_started_at <= now() - interval '1 hour' THEN now() ELSE counted.hour_started_at END,
      writes_in_hour    = CASE WHEN counted.hour_started_at <= now() - interval '1 hour' THEN 1 ELSE counted.writes_in_hour + 1 END
    RETURNING ceil(extract(epoch FROM greatest(
      CASE WHEN counted.writes_in_minute > c_writes_per_minute THEN counted.minute_started_at + interval '1 minute' END,
      CASE WHEN counted.writes_in_hour > c_writes_per_hour THEN counted.hour_started_at + interval '1 hour' END
    ) - now()))
    INTO v_seconds_to_wait;
  END IF;

  IF v_seconds_to_wait IS NULL THEN
    RETURN;
  END IF;

  RAISE SQLSTATE 'PGRST' USING
    MESSAGE = json_build_object(
      'code', 'rate_limit_exceeded',
      'message', 'Too many requests',
      'details', v_seconds_to_wait::text
    )::text,
    DETAIL = json_build_object(
      'status', 429,
      'headers', json_build_object('Retry-After', v_seconds_to_wait::text)
    )::text;
END;
$$;
COMMENT ON FUNCTION api_gate.limit_calls() IS 'PostgREST runs it before every call to the Data API, through pgrst.db_pre_request. The slot comes before the count because the writes of one person wait for each other on their row, each with a connection taken. A refused write undoes its own count, so the count stays at the limit.';
GRANT EXECUTE ON FUNCTION api_gate.limit_calls() TO anon, authenticated, service_role;

ALTER ROLE authenticator SET pgrst.db_pre_request = 'api_gate.limit_calls';
NOTIFY pgrst, 'reload config';
