-- ============================================================
-- Three Logging Tables: audit_logs, analytics_events, integration_logs
-- Append-only tables for audit trail, analytics, and integration tracking.
-- No audit fields (machine-generated, append-only — same rationale as system_logs).
-- Risk: SAFE (additive — new tables + functions)
-- ============================================================

-- ============================================================
-- 1. audit_logs — who did what, when, to which entity
-- ============================================================
CREATE TABLE public.audit_logs (
  id           uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid         REFERENCES auth.users(id),
  action       text         NOT NULL,
  entity_type  text,
  entity_id    text,
  before_data  jsonb,
  after_data   jsonb,
  ip_address   text,
  created_at   timestamptz  NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.audit_logs IS
  'Immutable audit trail. Records user actions on entities with before/after snapshots.';

CREATE INDEX idx_audit_logs_user_id_created_at
  ON public.audit_logs (user_id, created_at);
CREATE INDEX idx_audit_logs_entity
  ON public.audit_logs (entity_type, entity_id);

-- RLS: admin-only read, no direct writes
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY audit_logs_select_admin ON public.audit_logs
  FOR SELECT
  USING ((SELECT public.is_admin()));

-- SECURITY DEFINER insert function (bypasses RLS)
CREATE OR REPLACE FUNCTION public.log_audit_event(
  p_user_id     uuid,
  p_action      text,
  p_entity_type text    DEFAULT NULL,
  p_entity_id   text    DEFAULT NULL,
  p_before_data jsonb   DEFAULT NULL,
  p_after_data  jsonb   DEFAULT NULL,
  p_ip_address  text    DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data, ip_address)
  VALUES (p_user_id, p_action, p_entity_type, p_entity_id, p_before_data, p_after_data, p_ip_address);
END;
$$;

COMMENT ON FUNCTION public.log_audit_event(uuid, text, text, text, jsonb, jsonb, text) IS
  'Inserts an audit log entry. SECURITY DEFINER bypasses RLS.';

GRANT EXECUTE ON FUNCTION public.log_audit_event(uuid, text, text, text, jsonb, jsonb, text) TO authenticated, service_role;

-- ============================================================
-- 2. analytics_events — product analytics stored server-side
-- ============================================================
CREATE TABLE public.analytics_events (
  id           uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid         REFERENCES auth.users(id),
  event_name   text         NOT NULL,
  properties   jsonb,
  session_id   text,
  created_at   timestamptz  NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.analytics_events IS
  'Server-side product analytics events. Supplement to PostHog for DB-queryable analytics.';

CREATE INDEX idx_analytics_events_user_id_created_at
  ON public.analytics_events (user_id, created_at);
CREATE INDEX idx_analytics_events_event_name
  ON public.analytics_events (event_name);

-- RLS: admin-only read, no direct writes
ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY analytics_events_select_admin ON public.analytics_events
  FOR SELECT
  USING ((SELECT public.is_admin()));

-- SECURITY DEFINER insert function (bypasses RLS)
CREATE OR REPLACE FUNCTION public.log_analytics_event(
  p_user_id    uuid    DEFAULT NULL,
  p_event_name text    DEFAULT NULL,
  p_properties jsonb   DEFAULT NULL,
  p_session_id text    DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.analytics_events (user_id, event_name, properties, session_id)
  VALUES (p_user_id, p_event_name, p_properties, p_session_id);
END;
$$;

COMMENT ON FUNCTION public.log_analytics_event(uuid, text, jsonb, text) IS
  'Inserts an analytics event. SECURITY DEFINER bypasses RLS.';

GRANT EXECUTE ON FUNCTION public.log_analytics_event(uuid, text, jsonb, text) TO authenticated, service_role;

-- ============================================================
-- 3. integration_logs — third-party API call tracking
-- ============================================================
CREATE TABLE public.integration_logs (
  id               uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
  service          text         NOT NULL,
  direction        text         NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  status_code      int,
  request_summary  text,
  response_summary text,
  duration_ms      int,
  created_at       timestamptz  NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.integration_logs IS
  'Tracks inbound/outbound third-party API calls (Stripe webhooks, email sends, etc.).';

CREATE INDEX idx_integration_logs_service_created_at
  ON public.integration_logs (service, created_at);

-- RLS: admin-only read, no direct writes
ALTER TABLE public.integration_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY integration_logs_select_admin ON public.integration_logs
  FOR SELECT
  USING ((SELECT public.is_admin()));

-- SECURITY DEFINER insert function (bypasses RLS)
CREATE OR REPLACE FUNCTION public.log_integration_event(
  p_service          text,
  p_direction        text,
  p_status_code      int     DEFAULT NULL,
  p_request_summary  text    DEFAULT NULL,
  p_response_summary text    DEFAULT NULL,
  p_duration_ms      int     DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.integration_logs (service, direction, status_code, request_summary, response_summary, duration_ms)
  VALUES (p_service, p_direction, p_status_code, p_request_summary, p_response_summary, p_duration_ms);
END;
$$;

COMMENT ON FUNCTION public.log_integration_event(text, text, int, text, text, int) IS
  'Inserts an integration log entry. SECURITY DEFINER bypasses RLS.';

GRANT EXECUTE ON FUNCTION public.log_integration_event(text, text, int, text, text, int) TO authenticated, service_role;

-- ============================================================
-- Rollback
-- ============================================================
-- DROP FUNCTION IF EXISTS public.log_integration_event(text, text, int, text, text, int);
-- DROP POLICY IF EXISTS integration_logs_select_admin ON public.integration_logs;
-- DROP TABLE IF EXISTS public.integration_logs;
-- DROP FUNCTION IF EXISTS public.log_analytics_event(uuid, text, jsonb, text);
-- DROP POLICY IF EXISTS analytics_events_select_admin ON public.analytics_events;
-- DROP TABLE IF EXISTS public.analytics_events;
-- DROP FUNCTION IF EXISTS public.log_audit_event(uuid, text, text, text, jsonb, jsonb, text);
-- DROP POLICY IF EXISTS audit_logs_select_admin ON public.audit_logs;
-- DROP TABLE IF EXISTS public.audit_logs;
