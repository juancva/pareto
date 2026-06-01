-- =====================================================================================
-- Logging/audit hardening follow-ups (Phase 6). Four independent, reversible changes
-- that complete the work in 20260531213337 + 20260531232036 (ADR-0122):
--
--   P3-1  REVOKE the 6 write privileges FROM PUBLIC on the 7 append-only log tables.
--         Completes the S2 pattern (which revoked anon + authenticated); PUBLIC is the
--         implicit grant every role inherits, so locking it is the fork-safe default:
--         a future pg_dump or extension that GRANTs to PUBLIC cannot silently re-open a
--         write path on an append-only table. Recommended by the Phase-2 security review.
--
--   P3-2  Scope the enforce_append_only PURGE bypass to the 5 PURGEABLE tables only.
--         FOUND while writing the P3-2 test: the GUC bypass (app.purge_context='true')
--         was table-AGNOSTIC, so a DELETE on the KEEP-forever tables (audit_logs,
--         user_consents) SUCCEEDED whenever that GUC was set. The KEEP guarantee
--         (ADR-0122) rested only on the discipline that purge_* functions never target
--         those tables -- a weak, caller-dependent invariant. This whitelists the bypass
--         to {system_logs, integration_logs, analytics_events, email_logs, email_events}
--         so audit_logs + user_consents ALWAYS raise 42501 on UPDATE/DELETE, even under
--         the purge GUC. Structural enforcement of the forensic/consent record.
--         NOTE: row triggers do NOT fire on TRUNCATE. TRUNCATE on the KEEP tables is
--         gated by the privilege revoke (P3-1 here + anon/auth in 20260531213337), NOT by
--         this trigger. Trigger (UPDATE/DELETE) + grant revoke (TRUNCATE) together form
--         the KEEP guarantee for every application-reachable role; residual
--         owner/service_role TRUNCATE is the unavoidable trusted-boundary floor.
--
--   Fix   bulk_insert_notifications: replace the inline role check with the canonical
--         assert_internal_role(p_allow_direct => true) helper. The inline check was
--         fail-OPEN on a NULL role GUC (its guard only fired when the role was non-null
--         AND outside the allowlist); assert_internal_role fails CLOSED on NULL and is
--         the same gate the other SECURITY DEFINER writers use (record_email_event,
--         get_email_delivery_status). anon/authenticated EXECUTE is already revoked
--         (20260531011802), so this only tightens the NULL edge + restores consistency.
--
--   Fix   Correct the now-stale COMMENT on get_email_delivery_status: the function's
--         authenticated EXECUTE grant was revoked by 20260531032538, so the comment's
--         "GRANT authenticated for admin-facing callers" no longer holds. Comment-only.
--
-- All three are REVERSIBLE (re-GRANT / restore prior body / restore prior comment) and
-- non-destructive. Verified by scripts/verify-post-squash-hardening.sql (Class F now also
-- asserts the PUBLIC revoke) + the append-only DELETE-under-GUC test.
-- =====================================================================================

-- -------------------------------------------------------------------------------------
-- P3-1: REVOKE write privileges FROM PUBLIC on the 7 append-only / log tables.
-- Mirrors the anon+authenticated DO block in 20260531213337; same 7 tables, same 6
-- privileges, targeting PUBLIC. to_regclass-guarded so it is idempotent and safe whether
-- or not email_events (added by 20260525194545) is present on the running branch.
-- SELECT is intentionally NOT revoked (RLS gates reads); the app writes via SECURITY
-- DEFINER RPCs that run as the table owner, so the owner path is unaffected.
-- -------------------------------------------------------------------------------------
DO $$
DECLARE
  log_tables text[] := ARRAY[
    'audit_logs',
    'email_logs',
    'system_logs',
    'integration_logs',
    'analytics_events',
    'email_events',   -- added by 20260525194545; to_regclass guard keeps the loop safe pre/post that migration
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


-- -------------------------------------------------------------------------------------
-- P3-2: scope the enforce_append_only PURGE bypass to the PURGEABLE tables only.
-- Before: ANY table carrying this trigger was deletable under app.purge_context='true'.
-- After: only the 5 retention-purgeable tables bypass; audit_logs + user_consents
-- (KEEP-forever per ADR-0122) always fall through to the 42501. The purge_* functions
-- target only the 5 whitelisted tables, so purge behavior is unchanged.
-- -------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_append_only() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog'
    AS $$
BEGIN
  -- Privileged purge bypass: set ONLY inside the SECURITY DEFINER service_role
  -- purge_* functions (assert_internal_role + set_config gate both required), and
  -- honored ONLY for the retention-purgeable tables. The KEEP-forever tables
  -- (audit_logs, user_consents) are deliberately excluded so the forensic + consent
  -- record cannot be deleted even when the GUC is set.
  -- current_setting(..., true) returns NULL when the GUC is unset (missing_ok=true).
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


-- -------------------------------------------------------------------------------------
-- Fix: bulk_insert_notifications -> fail-closed internal-role gate.
-- CREATE OR REPLACE preserves existing grants (anon/authenticated stay revoked). Only
-- the gate changes: inline NULL-tolerant check -> assert_internal_role(true).
-- -------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bulk_insert_notifications(p_rows jsonb) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_result json;
BEGIN
  -- Fail-closed: only service_role / supabase_admin / postgres, or direct psql ('none').
  -- Rejects a NULL role GUC (the prior inline check let NULL through).
  PERFORM public.assert_internal_role(p_allow_direct => true);

  -- p_rows: [{user_id, title, body, type, metadata}]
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


-- -------------------------------------------------------------------------------------
-- Fix: correct the stale COMMENT on get_email_delivery_status.
-- 20260531032538 revoked authenticated EXECUTE; the comment must no longer claim a
-- GRANT to authenticated. Logic unchanged.
-- -------------------------------------------------------------------------------------
COMMENT ON FUNCTION public.get_email_delivery_status(text) IS 'Derives the current delivery status for an email_id from public.email_events by event-type PRECEDENCE (not arrival order), so out-of-order webhook delivery is safe: a late bounce still outranks an earlier-recorded delivered. Precedence (highest wins): complained > bounced > opened > clicked > delivered > delivery_delayed > sent. Returns the highest-precedence event present, or NULL if none. Replaces a mutable status column because email_logs is append-only. SECURITY DEFINER + assert_internal_role gate; service_role-only EXECUTE (anon + authenticated revoked by 20260531032538_anon_grant_least_privilege).';
