-- Security fix: revoke anon role from privileged and logging functions.
--
-- Problem (P0): Logging RPCs callable by anon = DoS vector + fake audit trail.
-- Admin RPCs callable by anon = defense-in-depth violation in forkable template.
--
-- Fix: REVOKE anon from all 14 functions. GRANT authenticated to logging
-- functions (they only had anon + service_role before).

BEGIN;

-- ============================================================
-- F1: Logging functions (remove anon, add authenticated)
-- ============================================================

REVOKE ALL ON FUNCTION public.log_event(text, text, text, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.log_event(text, text, text, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.log_audit_event(uuid, text, text, text, jsonb, jsonb, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.log_audit_event(uuid, text, text, text, jsonb, jsonb, text) TO authenticated;

REVOKE ALL ON FUNCTION public.log_analytics_event(uuid, text, jsonb, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.log_analytics_event(uuid, text, jsonb, text) TO authenticated;

REVOKE ALL ON FUNCTION public.log_integration_event(text, text, int, text, text, int) FROM anon;
GRANT EXECUTE ON FUNCTION public.log_integration_event(text, text, int, text, text, int) TO authenticated;

REVOKE ALL ON FUNCTION public.log_email(text, text, text, text, text, text, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.log_email(text, text, text, text, text, text, jsonb) TO authenticated;

-- ============================================================
-- F2: Admin functions (remove anon; authenticated + service_role remain)
-- ============================================================

REVOKE ALL ON FUNCTION public.deactivate_user(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.reactivate_user(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.update_user_app_role(uuid, text) FROM anon;
REVOKE ALL ON FUNCTION public.get_admin_users(int, int, text, text, text, text, text) FROM anon;
REVOKE ALL ON FUNCTION public.get_admin_audit_logs(text, int, text, uuid, text, text, timestamptz, timestamptz) FROM anon;
REVOKE ALL ON FUNCTION public.upsert_legal_page(text, text, text, boolean) FROM anon;
REVOKE ALL ON FUNCTION public.bulk_insert_notifications(jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.deactivate_my_account() FROM anon;

-- Trigger function (no need for anon to call directly)
REVOKE ALL ON FUNCTION public.auto_create_profile() FROM anon;

COMMIT;
