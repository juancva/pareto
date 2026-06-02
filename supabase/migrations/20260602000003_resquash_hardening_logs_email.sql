-- Post-Re-Squash Hardening: log/email function grants + append-only table REVOKEs
--
-- WHY THIS FILE EXISTS (read before deleting or "cleaning up"):
-- The 2026-06-02 re-squash folded all dev migrations into a single baseline via
-- `supabase db dump` (pg_dump). pg_dump re-emits the default GRANT ALL on every
-- public function and silently drops the manual REVOKEs (ADR-0096). The companion
-- migrations 20260602000001 (classes A/B/C) and 20260602000002 (class D1) re-apply
-- the original hardening, but they predate the email + log-retention functions, so
-- THIS file re-applies the remaining function-level REVOKE/GRANTs plus the
-- append-only table REVOKEs (class F) that the squash dropped.
--
-- Forward-only and idempotent. No destructive ops, no logic changes: only REVOKE of
-- bloated privileges and re-GRANT to service_role. Verified against the live local
-- DB on 2026-06-02 via scripts/verify-post-squash-hardening.sql.
--
-- Statements recovered verbatim from the proven migrations:
--   20260525185828_welcome_email_idempotency  (log_email, has_welcome_email)
--   20260525194545_email_events                (record_email_event, get_email_delivery_status)
--   20260531232036_log_retention_purge         (5 purge_* functions)
--   20260531213337_logging_audit_hardening      (class F: REVOKE FROM anon, authenticated)
--   20260601010317_logging_audit_hardening_followups (class F P3-1: REVOKE FROM PUBLIC)

-- ============================================================================
-- Section A: function EXECUTE grants dropped by pg_dump (service-role-only)
-- ============================================================================
REVOKE ALL ON FUNCTION public.log_email(text, text, text, text, text, text, jsonb, uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.log_email(text, text, text, text, text, text, jsonb, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.has_welcome_email(uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.has_welcome_email(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.record_email_event(text, text, text, timestamptz, jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.record_email_event(text, text, text, timestamptz, jsonb) TO service_role;

-- get_email_delivery_status: service_role only (a later migration revoked authenticated; probe Class D1).
REVOKE ALL ON FUNCTION public.get_email_delivery_status(text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_email_delivery_status(text) TO service_role;

-- Log-retention purge functions: service_role only (called by pg_cron / admin RPC).
REVOKE ALL ON FUNCTION public.purge_system_logs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_system_logs() TO service_role;

REVOKE ALL ON FUNCTION public.purge_integration_logs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_integration_logs() TO service_role;

REVOKE ALL ON FUNCTION public.purge_analytics_events() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_analytics_events() TO service_role;

REVOKE ALL ON FUNCTION public.purge_email_logs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_email_logs() TO service_role;

REVOKE ALL ON FUNCTION public.purge_email_events() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_email_events() TO service_role;

-- ============================================================================
-- Section F: append-only / log tables must NOT be write-able by anon, authenticated
-- or PUBLIC. SELECT is intentionally NOT revoked (RLS gates reads); the app writes
-- via SECURITY DEFINER RPCs that run as the table owner. to_regclass-guarded.
-- ============================================================================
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
        'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.%I FROM anon, authenticated',
        tbl
      );
      EXECUTE format(
        'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.%I FROM PUBLIC',
        tbl
      );
    END IF;
  END LOOP;
END $$;
