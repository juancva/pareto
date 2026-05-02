-- Restrict logging RPCs to service_role only.
-- These are SECURITY DEFINER functions that write to audit_logs, system_logs,
-- analytics_events, and integration_logs. Allowing authenticated/anon to call
-- them directly enables audit log tampering.
-- The app's logging layer (lib/logging/) uses createServiceClient() exclusively,
-- so this revoke does not break any existing flow.

REVOKE ALL ON FUNCTION public.log_event FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_audit_event FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_analytics_event FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_integration_event FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_email FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.log_event TO service_role;
GRANT EXECUTE ON FUNCTION public.log_audit_event TO service_role;
GRANT EXECUTE ON FUNCTION public.log_analytics_event TO service_role;
GRANT EXECUTE ON FUNCTION public.log_integration_event TO service_role;
GRANT EXECUTE ON FUNCTION public.log_email TO service_role;
