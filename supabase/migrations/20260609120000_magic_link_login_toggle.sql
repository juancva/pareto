-- Magic-link login toggle: admin-configurable availability of passwordless
-- sign-in on the login page (roadmap "Admin toggle: magic-link as a login method").
--
-- Two pieces:
--   1. Seed the `auth_magic_link_enabled` flag (public so the login page can
--      read it via get_public_app_settings as anon).
--   2. Allow anon to subscribe to the `app-settings-updates` Realtime topic so
--      the login page reacts live when an admin flips the flag.
--
-- SCOPE NOTE: this flag controls UI availability only. GoTrue's OTP endpoint
-- stays enabled; a user who already holds a magic link (or calls the API
-- directly) can still complete sign-in. It is a product toggle, not a
-- security boundary.

-- ============================================================================
-- 1. Flag seed (idempotent; forks that already customized the row keep theirs)
-- ============================================================================
INSERT INTO public.app_settings (key, value, description, value_type, is_public)
VALUES (
  'auth_magic_link_enabled',
  'true'::jsonb,
  'Whether the login page offers magic-link (passwordless) sign-in.',
  'boolean',
  true
)
ON CONFLICT (key) DO NOTHING;

-- ============================================================================
-- 2. Anon may subscribe to the app-settings topic
-- ============================================================================
-- Extends the two-layer broadcast ACL from 20260531011802_post_squash_security_
-- hardening.sql (Section B). The existing "App settings topic all authenticated"
-- policy covers signed-in sessions; the login page runs as anon and needs the
-- same ping to refresh the magic-link flag live.
-- SAFE: the broadcast payload from broadcast_app_settings_change() is
-- {event, key, updated_at} ONLY -- never a value. An anon subscriber re-fetches
-- via get_public_app_settings, which is gated to is_public rows. The standing
-- constraint from Section B still applies: never put sensitive data in an
-- app_settings KEY name.
-- SQUASH NOTE: pg_dump --schema=public drops realtime.messages policies; the
-- post-squash hardening migration must re-create this policy alongside the
-- existing three. Guard: scripts/verify-post-squash-hardening.sql (Class B).
DROP POLICY IF EXISTS "App settings topic anon" ON realtime.messages;
CREATE POLICY "App settings topic anon" ON realtime.messages
  FOR SELECT TO anon
  USING (realtime.topic() = 'app-settings-updates');
