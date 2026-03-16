-- Revoke audit/analytics/integration logging RPCs from authenticated role.
-- These are append-only audit tables — only service_role should write to them.
-- Matches the pattern established for log_event() in review_fixes.sql (FIX 3).

REVOKE EXECUTE ON FUNCTION public.log_audit_event(uuid, text, text, text, jsonb, jsonb, text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.log_analytics_event(uuid, text, jsonb, text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.log_integration_event(text, text, integer, text, text, integer) FROM authenticated;

-- Add FORCE ROW LEVEL SECURITY to logging tables (matches core tables standard).
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.integration_logs FORCE ROW LEVEL SECURITY;

-- Fix SELECT policies to explicitly target authenticated role (defense-in-depth).
DROP POLICY IF EXISTS audit_logs_select_admin ON public.audit_logs;
CREATE POLICY audit_logs_select_admin ON public.audit_logs
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS analytics_events_select_admin ON public.analytics_events;
CREATE POLICY analytics_events_select_admin ON public.analytics_events
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS integration_logs_select_admin ON public.integration_logs;
CREATE POLICY integration_logs_select_admin ON public.integration_logs
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));
