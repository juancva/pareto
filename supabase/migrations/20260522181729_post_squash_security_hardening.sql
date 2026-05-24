-- Post-Squash Security Hardening (iter-11 follow-on to the 2026-05-19 squash)
--
-- The squashed baseline (20260519195650_squashed_baseline.sql) was produced by
-- `supabase db dump`, which does NOT preserve:
--   1. Manual REVOKEs applied AFTER the GRANT ALL pg_dump emits.
--   2. Policies in the `realtime` schema (only `public` schema is dumped).
--   3. Explicit `TO <role>` clauses on storage policies that were re-issued in
--      iter-7 / iter-8 hardening passes.
--
-- This migration is forward-only and idempotent. It re-asserts the security
-- posture lost in the squash. No destructive operations, no logic changes:
-- only REVOKE of bloated privileges and (re-)CREATE of missing policies.
--
-- Reference signatures verified against the live local DB on 2026-05-22:
--   - All 8 functions in Section A had EXECUTE granted to anon AND
--     authenticated post-reset (P0 confirmed for ALL 8, including
--     create_notification and get_push_tokens_for_users which the audit
--     thought might already be clean).
--   - realtime.messages: 0 policies returned by pg_policies (both lost).
--   - storage.objects avatar policies: SELECT correct on {authenticated};
--     INSERT/UPDATE/DELETE on {public} (3 policies need re-issue, not 4).

-- ============================================================================
-- Section A: REVOKE EXECUTE from anon, authenticated on internal-only
-- SECURITY DEFINER functions (P0 #1)
-- ============================================================================
-- These 8 functions are called only by:
--   - service_role (Edge Functions via service client)
--   - postgres / supabase_admin (triggers, direct SQL)
-- Each function enforces this with an inline `assert_internal_role()` or
-- `current_setting('role')` check, so a direct call from anon/authenticated
-- already fails with 42501. The REVOKE removes the surface area entirely.
-- Per agent-os/standards/database/function-security.md (least privilege).

REVOKE EXECUTE ON FUNCTION public.log_audit_event(p_user_id uuid, p_action text, p_entity_type text, p_entity_id text, p_before_data jsonb, p_after_data jsonb, p_ip_address text) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.log_email(p_to_email text, p_subject text, p_template text, p_provider_id text, p_status text, p_error_message text, p_metadata jsonb) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.log_event(p_level text, p_source text, p_message text, p_context jsonb) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.log_integration_event(p_service text, p_direction text, p_status_code integer, p_request_summary text, p_response_summary text, p_duration_ms integer) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.log_analytics_event(p_user_id uuid, p_event_name text, p_properties jsonb, p_session_id text) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.bulk_insert_notifications(p_rows jsonb) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.create_notification(p_user_id uuid, p_title text, p_body text, p_type text, p_metadata jsonb, p_created_by uuid) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.get_push_tokens_for_users(p_user_ids uuid[]) FROM anon, authenticated;

-- ============================================================================
-- Section B: Re-create `realtime.messages` SELECT policies (P0 #2)
-- ============================================================================
-- pg_dump does not export policies outside `public`, so the 2 topic-ACL
-- policies that gate broadcasts from broadcast_* trigger functions were lost.
-- Without them, EVERY authenticated client could subscribe to ANY private
-- topic and receive admin-scoped events (audit logs, user updates, etc.).
--
-- Topic strings verified against the broadcast_* function bodies in the
-- squashed baseline (lines 271-388):
--   - 'admin-users-updates'       (broadcast_admin_users_change)
--   - 'app-settings-updates'      (broadcast_app_settings_change)
--   - 'admin-audit-logs-updates'  (broadcast_audit_log_insert)
--   - 'legal-pages-updates'       (broadcast_legal_pages_change)
--   - 'user:{uid}:profile'        (broadcast_profile_change)

DROP POLICY IF EXISTS "Admin realtime topics" ON realtime.messages;
CREATE POLICY "Admin realtime topics" ON realtime.messages
  FOR SELECT TO authenticated
  USING (
    realtime.topic() IN (
      'admin-users-updates',
      'admin-audit-logs-updates',
      'app-settings-updates',
      'legal-pages-updates'
    )
    AND public.is_admin()
  );

DROP POLICY IF EXISTS "Profile topic owner only" ON realtime.messages;
CREATE POLICY "Profile topic owner only" ON realtime.messages
  FOR SELECT TO authenticated
  USING (
    realtime.topic() = 'user:' || (SELECT auth.uid())::text || ':profile'
  );

-- ============================================================================
-- Section C: Re-issue avatar storage policies with explicit `TO authenticated`
-- (P3 follow-on)
-- ============================================================================
-- The squashed baseline regressed 3 of the 4 avatar policies to PUBLIC role
-- (INSERT, UPDATE, DELETE). The USING/WITH CHECK predicates reference
-- auth.uid() which evaluates to NULL for anon (failing the comparison), so
-- this was not exploitable. However, it breaks the convention of explicit
-- role scoping established in iter-8 and would confuse future audits.
--
-- The SELECT policy ("Authenticated users can view avatars") is ALREADY on
-- {authenticated} per the live DB inspection, so it is omitted here. We
-- re-issue only the 3 that regressed. Predicates are copied verbatim from
-- the baseline (lines 4848-4860); only the role clause is added.

DROP POLICY IF EXISTS "User can upload own avatar" ON storage.objects;
CREATE POLICY "User can upload own avatar" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "User can update own avatar" ON storage.objects;
CREATE POLICY "User can update own avatar" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "User can delete own avatar" ON storage.objects;
CREATE POLICY "User can delete own avatar" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
