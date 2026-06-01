-- Log Retention Purge (Phase 2 -- ADR-0122)
--
-- Implements ADR-0122 (Log Retention Windows and Automated Purge). Adds an automated,
-- privileged purge path for the high-volume append-only log tables while preserving the
-- append-only guarantee for every non-purge caller.
--
-- Dependencies (MUST land before this migration):
--   1. ADR-0122: the retention decision + GUC-bypass mechanism.
--   2. 20260531213337_logging_audit_hardening.sql (Phase 1): REVOKEd write DML from
--      anon/authenticated on all 7 log tables. That REVOKE is what makes the GUC bypass
--      below privilege-safe: no unprivileged caller can both set app.purge_context AND
--      hold DELETE on the table.
--
-- Mechanism (ADR-0122 "Append-only-bypass mechanism"):
--   enforce_append_only is the SHARED trigger function on 7 append-only tables. We extend
--   it to skip its RAISE ONLY when the txn-local GUC app.purge_context = 'true'. Each
--   purge function is SECURITY DEFINER (owner postgres), service_role-only by grant, and
--   calls assert_internal_role (defense-in-depth) + sets the GUC via
--   set_config('app.purge_context','true', true) (txn-local) immediately before its DELETE.
--
-- Retention windows (ADR-0122):
--   system_logs 90d, integration_logs 90d, analytics_events 180d,
--   email_logs 180d, email_events 180d.
--   audit_logs + user_consents: KEEP indefinitely (compliance / GDPR).
--
-- Test gate (2.3): a normal DELETE/UPDATE on any of the 7 append-only tables still RAISES
--   42501 AFTER this migration. The test MUST run in a fresh transaction where
--   app.purge_context is NOT set (set_config is txn-local; testing in the same txn as a
--   purge call would give a false PASS).


-- =============================================================================
-- 1: Extend enforce_append_only with GUC bypass + harden search_path
-- =============================================================================
--
-- CREATE OR REPLACE preserves function identity: all 7 existing triggers (baseline:3586-3606
-- + email_events trigger from 20260525194545:65) pick up the new body with no re-attach.
-- The ONLY behavioral changes vs the baseline:
--   (a) When app.purge_context = 'true' (set ONLY inside the SECURITY DEFINER service_role
--       purge fns), the trigger allows the row operation and returns the TG_OP-appropriate
--       row. For every other caller (GUC unset or not 'true') the behavior is identical to
--       the baseline: RAISE 42501.
--   (b) SET search_path = 'pg_catalog' is added (folded from Phase-5 nice-to-have; editing
--       this function once, not twice).
--
-- Security model: the GUC is set EXCLUSIVELY inside these purge functions. Combined with
-- Phase-1's REVOKE, no unprivileged caller can both set the GUC and hold DELETE. The
-- bypass is privilege-safe only because both layers (REVOKE + GUC) are present.
--
-- current_setting('app.purge_context', true): the second arg (missing_ok=true) returns
-- NULL (not an error) when the setting has never been defined, covering fresh DB resets.

CREATE OR REPLACE FUNCTION "public"."enforce_append_only"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_catalog'
    AS $$
BEGIN
  -- Privileged purge bypass: set ONLY inside the SECURITY DEFINER service_role
  -- purge_* functions (assert_internal_role + set_config gate both required).
  -- current_setting(..., true) returns NULL when the GUC is unset (missing_ok=true).
  IF current_setting('app.purge_context', true) = 'true' THEN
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

COMMENT ON FUNCTION "public"."enforce_append_only"() IS
'Raise on UPDATE or DELETE so log / audit / consent tables stay immutable. '
'Exception: when the txn-local GUC app.purge_context = ''true'' (set ONLY inside the '
'SECURITY DEFINER service_role purge_* functions via assert_internal_role + set_config), '
'the operation is allowed so scheduled retention purges can delete expired rows (ADR-0122).';


-- =============================================================================
-- 2: Per-table purge functions (SECURITY DEFINER, service_role-only)
-- =============================================================================
--
-- Defense-in-depth pattern (matches codebase convention: log_email, record_email_event):
--   (1) GRANT-only: REVOKE from PUBLIC/anon/authenticated + GRANT to service_role.
--   (2) assert_internal_role(p_allow_direct => true): fail-closed role gate inside the fn.
--       p_allow_direct=true because pg_cron's worker GUC 'role' is typically 'none'
--       (direct SQL path), which the default mode (false) rejects. The grant already
--       prevents unprivileged PostgREST callers; p_allow_direct only opens the direct path.
--
-- Two-layer privilege safety: without the REVOKE from Phase 1, a crafted PostgREST call
-- could attempt set_config then call the fn. With both REVOKE (table-grant) and
-- assert_internal_role (role-gate), neither layer alone is sufficient to bypass.
--
-- REVOKE pattern: REVOKE FROM PUBLIC (covers the default-PUBLIC grant that pg_dump emits
-- on every function) plus explicit FROM anon, authenticated (covers explicit grants).
-- Both are needed per supabase/post-squash-hardening standard.
--
-- SET search_path = 'pg_catalog', 'public': two-schema path. 'public' needed for
-- public.assert_internal_role, public.<table>.

-- system_logs: 90 days
CREATE OR REPLACE FUNCTION "public"."purge_system_logs"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.system_logs WHERE created_at < now() - interval '90 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
ALTER FUNCTION "public"."purge_system_logs"() OWNER TO "postgres";
REVOKE ALL ON FUNCTION "public"."purge_system_logs"() FROM PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."purge_system_logs"() TO "service_role";
COMMENT ON FUNCTION "public"."purge_system_logs"() IS
'Retention purge: deletes system_logs rows older than 90 days (ADR-0122). '
'SECURITY DEFINER + assert_internal_role gate + app.purge_context GUC bypass. '
'service_role-only. Returns row count deleted. Safe to call directly in local dev.';

-- integration_logs: 90 days
CREATE OR REPLACE FUNCTION "public"."purge_integration_logs"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.integration_logs WHERE created_at < now() - interval '90 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
ALTER FUNCTION "public"."purge_integration_logs"() OWNER TO "postgres";
REVOKE ALL ON FUNCTION "public"."purge_integration_logs"() FROM PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."purge_integration_logs"() TO "service_role";
COMMENT ON FUNCTION "public"."purge_integration_logs"() IS
'Retention purge: deletes integration_logs rows older than 90 days (ADR-0122). '
'SECURITY DEFINER + assert_internal_role gate + app.purge_context GUC bypass. '
'service_role-only. Returns row count deleted.';

-- analytics_events: 180 days
CREATE OR REPLACE FUNCTION "public"."purge_analytics_events"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.analytics_events WHERE created_at < now() - interval '180 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
ALTER FUNCTION "public"."purge_analytics_events"() OWNER TO "postgres";
REVOKE ALL ON FUNCTION "public"."purge_analytics_events"() FROM PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."purge_analytics_events"() TO "service_role";
COMMENT ON FUNCTION "public"."purge_analytics_events"() IS
'Retention purge: deletes analytics_events rows older than 180 days (ADR-0122). '
'SECURITY DEFINER + assert_internal_role gate + app.purge_context GUC bypass. '
'service_role-only. Returns row count deleted.';

-- email_logs: 180 days
CREATE OR REPLACE FUNCTION "public"."purge_email_logs"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.email_logs WHERE created_at < now() - interval '180 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
ALTER FUNCTION "public"."purge_email_logs"() OWNER TO "postgres";
REVOKE ALL ON FUNCTION "public"."purge_email_logs"() FROM PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."purge_email_logs"() TO "service_role";
COMMENT ON FUNCTION "public"."purge_email_logs"() IS
'Retention purge: deletes email_logs rows older than 180 days (ADR-0122). '
'SECURITY DEFINER + assert_internal_role gate + app.purge_context GUC bypass. '
'service_role-only. Returns row count deleted.';

-- email_events: 180 days
CREATE OR REPLACE FUNCTION "public"."purge_email_events"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.email_events WHERE created_at < now() - interval '180 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
ALTER FUNCTION "public"."purge_email_events"() OWNER TO "postgres";
REVOKE ALL ON FUNCTION "public"."purge_email_events"() FROM PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION "public"."purge_email_events"() TO "service_role";
COMMENT ON FUNCTION "public"."purge_email_events"() IS
'Retention purge: deletes email_events rows older than 180 days (ADR-0122). '
'SECURITY DEFINER + assert_internal_role gate + app.purge_context GUC bypass. '
'service_role-only. Returns row count deleted.';


-- =============================================================================
-- 3: Schedule purges with pg_cron (daily, off-peak UTC)
-- =============================================================================
--
-- pg_cron is installed in the squashed baseline but was never scheduled.
-- Cadence: daily. The retention WINDOW (the interval above) bounds the data;
-- cadence only bounds how stale a past-window row can be before deletion.
--
-- Idempotent: unschedule-if-exists then schedule, so db reset / re-apply never raises
-- "job already exists". Guards on to_regnamespace('cron') handle environments where
-- pg_cron schema is absent (raises NOTICE, does not error).
--
-- NOTE (ADR-0122): the pg_cron SCHEDULER may not fire in local Supabase. The purge
-- FUNCTIONS are testable directly in local (call + assert); scheduled firing is
-- verified in dev.

DO $$
DECLARE
  jobs text[][] := ARRAY[
    ARRAY['purge-system-logs',      '0 3 * * *',  'SELECT public.purge_system_logs()'],
    ARRAY['purge-integration-logs', '10 3 * * *', 'SELECT public.purge_integration_logs()'],
    ARRAY['purge-analytics-events', '20 3 * * *', 'SELECT public.purge_analytics_events()'],
    ARRAY['purge-email-logs',       '30 3 * * *', 'SELECT public.purge_email_logs()'],
    ARRAY['purge-email-events',     '40 3 * * *', 'SELECT public.purge_email_events()']
  ];
  j text[];
BEGIN
  IF to_regnamespace('cron') IS NULL THEN
    RAISE NOTICE 'pg_cron extension not found; purge functions created but not scheduled. Schedule manually or install pg_cron.';
    RETURN;
  END IF;

  FOREACH j SLICE 1 IN ARRAY jobs LOOP
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = j[1]) THEN
      PERFORM cron.unschedule(j[1]);
    END IF;
    PERFORM cron.schedule(j[1], j[2], j[3]);
  END LOOP;
END $$;
