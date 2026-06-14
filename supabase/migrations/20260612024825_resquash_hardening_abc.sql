-- Post-Squash Security Hardening (re-applied after the 2026-05-24 re-squash)
--
-- WHY THIS FILE EXISTS (read before deleting or "cleaning up"):
-- The squashed baseline (20260524035451_squashed_baseline.sql) was produced by
-- `supabase db dump` (pg_dump). pg_dump silently DROPS three classes of security
-- primitive (ADR-0096 / agent-os/standards/supabase/post-squash-hardening.md):
--   A. Manual REVOKEs applied AFTER the GRANT ALL that pg_dump re-emits on every
--      public function -> internal SECURITY DEFINER functions become callable by
--      anon + authenticated.
--   B. Policies in the `realtime` schema (pg_dump only exports `public`) -> every
--      private broadcast topic loses its ACL and silently delivers zero events.
--   C. Explicit `TO <role>` clauses on storage policies -> regress to {public}.
--
-- This is the SECOND time this regression shipped (first: 2026-05-19 squash, fixed
-- in commit 62bbf1f1; lost again in the 2026-05-24 re-squash). The guard against a
-- third recurrence is scripts/verify-post-squash-hardening.sql, wired into
-- scripts/squash-to-main.sh (Step 2b): it RAISEs and aborts the squash before a
-- regressed baseline can be committed. (A pgTAP CI test is not yet in place; the
-- squash-script probe is the current enforcement.)
--
-- Forward-only and idempotent. No destructive ops, no logic changes: only REVOKE of
-- bloated privileges and (re-)CREATE of missing policies. Verified against the live
-- local DB on 2026-05-31 (8 functions EXPOSED, realtime.messages = 0 policies,
-- 3 avatar storage policies on {public}).
--
-- Recovered from the proven hardening migration in commit 62bbf1f1
-- (20260522181729_post_squash_security_hardening.sql) with ONE deliberate change:
-- the `app-settings-updates` topic is split into its own all-authenticated policy
-- (see Section B for the rationale).

-- ============================================================================
-- Section A: REVOKE EXECUTE from anon, authenticated on internal-only
-- SECURITY DEFINER functions.
-- ============================================================================
-- Caller analysis (2026-05-31): every caller of these 8 functions uses the
-- service_role client (apps/web/lib/logging uses createServiceClient; the
-- send-push / send-email / storage-* Edge Functions use adminSupabase /
-- serviceClient). NONE call them as the authenticated user, so the REVOKE
-- removes attack surface without breaking a legitimate path.
-- Per agent-os/standards/database/function-security.md (least privilege).

REVOKE EXECUTE ON FUNCTION public.log_audit_event(p_user_id uuid, p_action text, p_entity_type text, p_entity_id text, p_before_data jsonb, p_after_data jsonb, p_ip_address text) FROM anon, authenticated;

-- NOTE: log_email gained an 8th arg (p_user_id uuid) in the 2026-05-25
-- email_events migration, AFTER the 2026-05-22 hardening this was recovered
-- from. Signature verified against the live DB on 2026-05-31.
REVOKE EXECUTE ON FUNCTION public.log_email(p_to_email text, p_subject text, p_template text, p_provider_id text, p_status text, p_error_message text, p_metadata jsonb, p_user_id uuid) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.log_event(p_level text, p_source text, p_message text, p_context jsonb) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.log_integration_event(p_service text, p_direction text, p_status_code integer, p_request_summary text, p_response_summary text, p_duration_ms integer) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.log_analytics_event(p_user_id uuid, p_event_name text, p_properties jsonb, p_session_id text) FROM anon, authenticated;




-- upsert_legal_page: the ONLY function here that pg_dump actually re-GRANTed to
-- anon + authenticated (the logging/notification fns above kept service_role-only
-- grants in the baseline; their REVOKEs are belt-and-suspenders). This lost the
-- Wave 3F REVOKE (commit e948cfe3, migration 20260502164219). Caller analysis
-- (2026-05-31): sole caller is the service_role server action
-- apps/web/lib/actions/admin/upsert-legal-page.ts; zero client/edge callers.
-- The action sanitizes HTML (apps/web/lib/sanitize-html.ts) BEFORE the RPC; the
-- RPC stores HTML verbatim, so a direct authenticated call would bypass the only
-- XSS gate. Re-revoking restores the single-trusted-caller model.
REVOKE EXECUTE ON FUNCTION public.upsert_legal_page(p_slug text, p_title text, p_content_html text, p_is_published boolean, p_expected_updated_at timestamp with time zone, p_actor_id uuid) FROM anon, authenticated;

-- ============================================================================
-- Section B: Re-create `realtime.messages` SELECT policies.
-- ============================================================================
-- Two-layer broadcast authorization (agent-os/standards/supabase/
-- realtime-broadcast-hardening.md): the broadcast_* triggers send with
-- private=true; these SELECT policies are the second layer gating who may
-- subscribe. Topic strings verified against the broadcast_* function bodies in
-- the squashed baseline:
--   - 'admin-users-updates'       (broadcast_admin_users_change)
--   - 'admin-audit-logs-updates'  (broadcast_audit_log_insert)
--   - 'legal-pages-updates'       (broadcast_legal_pages_change)
--   - 'app-settings-updates'      (broadcast_app_settings_change)
--   - 'user:{uid}:profile'        (broadcast_profile_change)
--
-- The two policies below cover DISJOINT topic sets, so the Postgres OR-merge of
-- permissive policies never widens an admin topic to non-admins.

-- Admin-scoped topics: only platform admins may subscribe.
DROP POLICY IF EXISTS "Admin realtime topics" ON realtime.messages;
CREATE POLICY "Admin realtime topics" ON realtime.messages
  FOR SELECT TO authenticated
  USING (
    realtime.topic() IN (
      'admin-users-updates',
      'admin-audit-logs-updates',
      'legal-pages-updates'
    )
    AND public.is_admin()
  );

-- App settings topic: readable by ALL authenticated users (NOT only admins).
-- WHY the wider scope (deliberate divergence from the recovered baseline):
-- app_settings drives app-wide branding. The brand name + browser <title> render
-- in the sidebar for EVERY authenticated user (apps/web/app/(app)/layout.tsx),
-- and admin-managed logo + per-channel email branding are planned next, so the
-- branding surface will only grow. Every session must receive the "settings
-- changed" ping to refresh live (apps/web/components/realtime/app-settings-listener.tsx).
-- SAFE: the broadcast payload is {event, key, updated_at} ONLY -- never a value.
-- A non-admin receiving the ping re-fetches via get_public_app_settings, which is
-- RLS-gated to is_public rows. CONSTRAINT to keep this safe: never put sensitive
-- data in an app_settings KEY name -- the key name travels in this broadcast.
DROP POLICY IF EXISTS "App settings topic all authenticated" ON realtime.messages;
CREATE POLICY "App settings topic all authenticated" ON realtime.messages
  FOR SELECT TO authenticated
  USING (realtime.topic() = 'app-settings-updates');

-- Profile topic: each user may subscribe only to their own profile channel.
DROP POLICY IF EXISTS "Profile topic owner only" ON realtime.messages;
CREATE POLICY "Profile topic owner only" ON realtime.messages
  FOR SELECT TO authenticated
  USING (
    realtime.topic() = 'user:' || (SELECT auth.uid())::text || ':profile'
  );

-- ============================================================================
-- Section C: Re-issue avatar storage policies with explicit `TO authenticated`.
-- ============================================================================
-- pg_dump regressed 3 of the 4 avatar policies to the PUBLIC role (INSERT,
-- UPDATE, DELETE) AND dropped the `OR public.is_admin()` branch each squash. The
-- SELECT policy ("Authenticated users can view avatars") is already on
-- {authenticated}, so only the 3 regressed policies are re-issued. Two facts the
-- squash keeps losing (this is the third recurrence; integration test
-- avatar-storage-rls is the regression guard):
--   1. Role clause MUST be `TO authenticated` (auth.uid() is NULL for anon, so it
--      was never exploitable, but PUBLIC breaks the role-scoping convention).
--   2. The write predicates MUST include `OR public.is_admin()`: the Edit User
--      flow uploads to the TARGET user's folder while authenticated as admin, so
--      own-folder-only INSERT/UPDATE/DELETE returns RLS 42501 (was migration
--      20260510214510, restored 2026-06-13). Renamed to "User or admin can ..."
--      so the admin branch is visible in the policy name.

DROP POLICY IF EXISTS "User can upload own avatar" ON storage.objects;
DROP POLICY IF EXISTS "User or admin can upload avatar" ON storage.objects;
CREATE POLICY "User or admin can upload avatar" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "User can update own avatar" ON storage.objects;
DROP POLICY IF EXISTS "User or admin can update avatar" ON storage.objects;
CREATE POLICY "User or admin can update avatar" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR public.is_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "User can delete own avatar" ON storage.objects;
DROP POLICY IF EXISTS "User or admin can delete avatar" ON storage.objects;
CREATE POLICY "User or admin can delete avatar" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR public.is_admin()
    )
  );

-- ============================================================================
-- Section B-extra: realtime.messages topic policies added AFTER the prior
-- post-squash hardening migration (recovered here so the squash probe's 5-named-
-- policy Class B check passes). pg_dump drops realtime.* policies every squash.
-- ============================================================================

-- App settings topic (anon): the login page subscribes as anon to live-refresh
-- branding. Recovered from 20260609120000_magic_link_login_toggle.
DROP POLICY IF EXISTS "App settings topic anon" ON realtime.messages;
CREATE POLICY "App settings topic anon" ON realtime.messages
  FOR SELECT TO anon
  USING (realtime.topic() = 'app-settings-updates');

-- Legal pages topic (anon + authenticated): /legal/* Live Refresh for signed-out
-- and signed-in visitors. Recovered from 20260610045429_legal_pages_realtime_anon.
DROP POLICY IF EXISTS "Legal pages topic public" ON realtime.messages;
CREATE POLICY "Legal pages topic public" ON realtime.messages
  FOR SELECT TO anon, authenticated
  USING (realtime.topic() = 'legal-pages-updates');
