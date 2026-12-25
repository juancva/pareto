DO $$
DECLARE
  log_tables text[] := ARRAY[
    'audit_logs',
    'email_logs',
    'system_logs',
    'integration_logs',
    'analytics_events',
    'email_events',
    'user_consents'
  ];
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY log_tables LOOP
    IF to_regclass('public.' || quote_ident(tbl)) IS NOT NULL THEN
      EXECUTE format(
        'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.%I FROM PUBLIC',
        tbl
      );
    END IF;
  END LOOP;
END $$;


CREATE OR REPLACE FUNCTION public.enforce_append_only() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
BEGIN
  -- The tables audit_logs and user_consents stay out of this list, because they must never be purged.
  IF current_setting('app.purge_context', true) = 'true'
     AND TG_TABLE_NAME IN (
       'system_logs', 'integration_logs', 'analytics_events', 'email_logs', 'email_events'
     ) THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    ELSE
      RETURN NEW;
    END IF;
  END IF;

  RAISE EXCEPTION 'Table % is append-only; UPDATE and DELETE are not permitted', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;


CREATE OR REPLACE FUNCTION public.bulk_insert_notifications(p_rows jsonb) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_result json;
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  WITH inserted AS (
    INSERT INTO public.notifications (user_id, title, body, type, metadata)
    SELECT
      (r->>'user_id')::uuid,
      r->>'title',
      r->>'body',
      COALESCE(r->>'type', 'info'),
      COALESCE(r->'metadata', '{}'::jsonb)
    FROM jsonb_array_elements(p_rows) AS r
    RETURNING id, user_id
  )
  SELECT coalesce(
    json_agg(json_build_object('id', i.id, 'user_id', i.user_id)),
    '[]'::json
  ) INTO v_result
  FROM inserted i;

  RETURN json_build_object('data', v_result, 'error', null);
END;
$$;


COMMENT ON FUNCTION public.get_email_delivery_status(text) IS 'Derives the current delivery status for an email_id from public.email_events by event-type PRECEDENCE (not arrival order), so out-of-order webhook delivery is safe: a late bounce still outranks an earlier-recorded delivered. Precedence (highest wins): complained > bounced > opened > clicked > delivered > delivery_delayed > sent. Returns the highest-precedence event present, or NULL if none. Replaces a mutable status column because email_logs is append-only. SECURITY DEFINER + assert_internal_role gate; service_role-only EXECUTE (anon + authenticated revoked by 20260531032538_anon_grant_least_privilege).';
