-- Security hardening from full-review-loop iter-5
--
-- 1. FORCE ROW LEVEL SECURITY on push_tokens: every other user-data table in
--    the template has FORCE; push_tokens was the only outlier. Closes the
--    edge case where a misconfigured service running with a postgres-owner
--    role silently bypasses RLS on device tokens.
--
-- 2. Make ON DELETE explicit on 8 FKs to auth.users: today they default to
--    NO ACTION/RESTRICT, so deleting an auth.users row blocks if any audit
--    or log row references it. SET NULL preserves the audit row and loses
--    the actor pointer, matching the pattern already used on user_consents.
--    user_id and notifications.user_id (CASCADE) intentionally keep their
--    own semantics; only the actor pointers move to SET NULL.
--
-- Note: log RPCs (log_audit_event, log_analytics_event, log_event,
-- log_integration_event, log_email) were flagged by the reviewer as needing
-- REVOKE EXECUTE from authenticated/anon. Verified in baseline: those grants
-- already restrict to service_role only (baseline lines 4399-4415). Skipped.

BEGIN;

-- 1. FORCE RLS on push_tokens
ALTER TABLE public.push_tokens FORCE ROW LEVEL SECURITY;

-- 2. Explicit ON DELETE on 8 FKs (drop + re-add since Postgres has no ALTER FK action)
ALTER TABLE public.analytics_events
  DROP CONSTRAINT analytics_events_user_id_fkey,
  ADD CONSTRAINT analytics_events_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.audit_logs
  DROP CONSTRAINT audit_logs_user_id_fkey,
  ADD CONSTRAINT audit_logs_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.notifications
  DROP CONSTRAINT notifications_created_by_fkey,
  ADD CONSTRAINT notifications_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.notifications
  DROP CONSTRAINT notifications_updated_by_fkey,
  ADD CONSTRAINT notifications_updated_by_fkey
    FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.user_consents
  DROP CONSTRAINT user_consents_created_by_fkey,
  ADD CONSTRAINT user_consents_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.user_files
  DROP CONSTRAINT user_files_created_by_fkey,
  ADD CONSTRAINT user_files_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.user_files
  DROP CONSTRAINT user_files_deleted_by_fkey,
  ADD CONSTRAINT user_files_deleted_by_fkey
    FOREIGN KEY (deleted_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.user_files
  DROP CONSTRAINT user_files_updated_by_fkey,
  ADD CONSTRAINT user_files_updated_by_fkey
    FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;

COMMIT;
