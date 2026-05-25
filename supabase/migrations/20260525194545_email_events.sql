-- Email delivery events: append-only webhook event log (Task C0, Track C).
--
-- Captures Resend delivery lifecycle events (sent/delivered/opened/clicked/
-- bounced/complained/delivery_delayed) as an append-only log. The Resend webhook
-- handler (Edge Function) calls record_email_event() per Svix message, deduped by
-- svix_id, never mutating email_logs.
--
-- Design (append-only respecting): email_logs has the append_only_email_logs
-- trigger (enforce_append_only) which RAISEs on ANY UPDATE or DELETE. Delivery
-- status is therefore NOT stored mutably on email_logs. Instead it is DERIVED on
-- read from email_events by event-type precedence (get_email_delivery_status),
-- which is robust to out-of-order webhook arrival (e.g. a bounce whose payload
-- timestamp predates a delivered still wins because precedence, not arrival time,
-- decides). The same enforce_append_only trigger guards email_events itself for
-- consistency with email_logs / audit_logs.
--
-- Standards: database/migration-safety, supabase/security-definer-trigger-bypass
-- (mirrors the log_* pattern: SECURITY DEFINER + empty search_path +
-- assert_internal_role gate + OWNER postgres + REVOKE/GRANT), supabase/rls-pragmatic
-- (admin-read only; no write policy because service_role writes via the RPC and
-- bypasses RLS), database/event-logging.

-- 1. Append-only event log. svix_id is the dedup gate (Svix message id from the
--    webhook header); email_id correlates to email_logs.provider_id (Resend email
--    id). occurred_at is the event time from the payload; created_at is local
--    insert time.
CREATE TABLE public.email_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  svix_id text UNIQUE NOT NULL,
  email_id text NOT NULL,
  event_type text NOT NULL CHECK (event_type = ANY (ARRAY[
    'sent'::text,
    'delivered'::text,
    'delivery_delayed'::text,
    'opened'::text,
    'clicked'::text,
    'bounced'::text,
    'complained'::text
  ])),
  occurred_at timestamptz NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.email_events OWNER TO postgres;

-- Correlation index: status derivation and admin lookups filter by email_id.
CREATE INDEX idx_email_events_email_id ON public.email_events (email_id);

COMMENT ON TABLE public.email_events IS 'Append-only delivery-event log for emails (Resend webhooks). Deduped by svix_id (UNIQUE). Delivery status is DERIVED on read via public.get_email_delivery_status() by event-type precedence, never stored mutably on email_logs (which is append-only). Writes only via public.record_email_event (SECURITY DEFINER, service_role); the enforce_append_only trigger blocks UPDATE/DELETE.';

-- 2. RLS: enable + force, mirroring email_logs. Admin-read only via is_admin().
--    No insert/update/delete policy: writes happen exclusively through
--    record_email_event (SECURITY DEFINER, service_role) which bypasses RLS, and
--    the append-only trigger forbids mutation. INSERT/UPDATE parity is N/A: there
--    is no write policy to keep in parity (least privilege, fail closed).
ALTER TABLE public.email_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_events FORCE ROW LEVEL SECURITY;

CREATE POLICY "email_events_select_admin" ON public.email_events
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin() AS is_admin));

-- 3. Append-only guard, consistent with email_logs / audit_logs / system_logs.
CREATE TRIGGER append_only_email_events
  BEFORE DELETE OR UPDATE ON public.email_events
  FOR EACH ROW EXECUTE FUNCTION public.enforce_append_only();

-- Table-level grants mirror email_logs (RLS still gates row access; writes are
-- via the SECURITY DEFINER RPC).
GRANT ALL ON TABLE public.email_events TO anon;
GRANT ALL ON TABLE public.email_events TO authenticated;
GRANT ALL ON TABLE public.email_events TO service_role;

-- 4. Idempotent webhook event recorder. Mirrors the log_email security pattern:
--    SECURITY DEFINER, empty search_path, assert_internal_role gate (p_allow_direct
--    => true so seeds/migrations/psql can record), OWNER postgres, REVOKE from
--    PUBLIC + GRANT to service_role. Dedup via svix_id UNIQUE + ON CONFLICT DO
--    NOTHING; RETURN FOUND distinguishes a newly-recorded event (true) from a
--    duplicate already processed (false). Does NOT mutate email_logs (append-only).
CREATE OR REPLACE FUNCTION public.record_email_event(
  p_svix_id text,
  p_email_id text,
  p_event_type text,
  p_occurred_at timestamptz,
  p_payload jsonb DEFAULT '{}'::jsonb
) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.email_events (svix_id, email_id, event_type, occurred_at, payload)
  VALUES (p_svix_id, p_email_id, p_event_type, p_occurred_at, p_payload)
  ON CONFLICT (svix_id) DO NOTHING;

  RETURN FOUND;  -- true = newly recorded; false = duplicate (already processed)
END;
$$;

ALTER FUNCTION public.record_email_event(text, text, text, timestamptz, jsonb) OWNER TO postgres;

COMMENT ON FUNCTION public.record_email_event(text, text, text, timestamptz, jsonb) IS 'Idempotent webhook event recorder for email delivery events. Dedup via svix_id UNIQUE + ON CONFLICT DO NOTHING. Returns true if the event was newly recorded, false if it was a duplicate (already processed). SECURITY DEFINER bypasses RLS; role gate via public.assert_internal_role(p_allow_direct => true). Does NOT mutate email_logs (append-only): delivery status is derived on read via public.get_email_delivery_status.';

REVOKE ALL ON FUNCTION public.record_email_event(text, text, text, timestamptz, jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.record_email_event(text, text, text, timestamptz, jsonb) TO service_role;

-- 5. Read helper: derive the CURRENT delivery status for an email by event-type
--    PRECEDENCE, not by arrival order. This is what makes out-of-order webhook
--    delivery safe: a late-arriving bounce (whose occurred_at predates a delivered
--    event) still wins because precedence ranks it higher. Precedence (highest
--    wins): complained > bounced > opened > clicked > delivered > delivery_delayed
--    > sent. Negative-terminal states (complained, bounced) outrank positive
--    engagement (opened, clicked) which outrank plain delivery. Returns the
--    highest-precedence event_type present for the email, or NULL if no events.
--
--    Same security pattern as record_email_event, plus GRANT to authenticated so
--    admin-facing callers (RLS-backed) can read the derived status.
CREATE OR REPLACE FUNCTION public.get_email_delivery_status(
  p_email_id text
) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_status text;
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  SELECT e.event_type INTO v_status
  FROM public.email_events e
  WHERE e.email_id = p_email_id
  ORDER BY (CASE e.event_type
    WHEN 'complained'        THEN 6
    WHEN 'bounced'           THEN 5
    WHEN 'opened'            THEN 4
    WHEN 'clicked'           THEN 3
    WHEN 'delivered'         THEN 2
    WHEN 'delivery_delayed'  THEN 1
    WHEN 'sent'              THEN 0
    ELSE -1
  END) DESC
  LIMIT 1;

  RETURN v_status;
END;
$$;

ALTER FUNCTION public.get_email_delivery_status(text) OWNER TO postgres;

COMMENT ON FUNCTION public.get_email_delivery_status(text) IS 'Derives the current delivery status for an email_id from public.email_events by event-type PRECEDENCE (not arrival order), so out-of-order webhook delivery is safe: a late bounce still outranks an earlier-recorded delivered. Precedence (highest wins): complained > bounced > opened > clicked > delivered > delivery_delayed > sent. Returns the highest-precedence event present, or NULL if none. Replaces a mutable status column because email_logs is append-only. SECURITY DEFINER + assert_internal_role gate; GRANT authenticated for admin-facing (RLS-backed) callers.';

REVOKE ALL ON FUNCTION public.get_email_delivery_status(text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_email_delivery_status(text) TO service_role;
GRANT ALL ON FUNCTION public.get_email_delivery_status(text) TO authenticated;
