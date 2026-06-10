-- Legal pages live refresh: open the `legal-pages-updates` Realtime topic to
-- public readers so /legal/{terms,privacy} can react live to admin edits
-- (Mechanism B "Live Refresh": broadcast ping -> RealtimeRefreshListener ->
-- router.refresh()).
--
-- Until now the topic was gated by is_admin() ("Admin realtime topics" policy
-- in 20260531011802_post_squash_security_hardening.sql Section B): only the
-- admin legal editor (useLegalPages) consumed it. The public legal pages are
-- anon-readable RSC surfaces, so anon AND non-admin authenticated sessions
-- need the same ping. Permissive policies OR-merge, so this widens ONLY the
-- legal topic; the other admin topics stay admin-gated.
--
-- SAFE: the broadcast payload from broadcast_legal_pages_change() is
-- {event, updated_at} ONLY -- never page content. Subscribers re-fetch via
-- get_legal_page, which is anon-callable and serves published content only.
-- SQUASH NOTE: pg_dump --schema=public drops realtime.messages policies; the
-- post-squash hardening migration must re-create this policy alongside the
-- existing ones. Guard: scripts/verify-post-squash-hardening.sql (Class B).
DROP POLICY IF EXISTS "Legal pages topic public" ON realtime.messages;
CREATE POLICY "Legal pages topic public" ON realtime.messages
  FOR SELECT TO anon, authenticated
  USING (realtime.topic() = 'legal-pages-updates');

-- Keep the function's self-description in sync: the topic is no longer
-- admin-only and the public legal pages now consume it via Live Refresh.
COMMENT ON FUNCTION public.broadcast_legal_pages_change() IS
  'Broadcasts a private Realtime event on legal_pages changes. Consumers: useLegalPages (admin editor, Live Query) and the legal-pages RealtimeRefreshListener on /legal/* (Live Refresh, anon). Topic ACL: realtime.messages policies "Admin realtime topics" + "Legal pages topic public".';
