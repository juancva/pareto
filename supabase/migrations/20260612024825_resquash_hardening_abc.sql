-- WHY: pg_dump drops these revokes and policies on every squash, so re-apply this file after one.
REVOKE EXECUTE ON FUNCTION public.log_audit_event(p_user_id uuid, p_action text, p_entity_type text, p_entity_id text, p_before_data jsonb, p_after_data jsonb, p_ip_address text) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.log_email(p_to_email text, p_subject text, p_template text, p_provider_id text, p_status text, p_error_message text, p_metadata jsonb, p_user_id uuid) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.log_event(p_level text, p_source text, p_message text, p_context jsonb) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.log_integration_event(p_service text, p_direction text, p_status_code integer, p_request_summary text, p_response_summary text, p_duration_ms integer) FROM anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.log_analytics_event(p_user_id uuid, p_event_name text, p_properties jsonb, p_session_id text) FROM anon, authenticated;




REVOKE EXECUTE ON FUNCTION public.upsert_legal_page(p_slug text, p_title text, p_content_html text, p_is_published boolean, p_expected_updated_at timestamp with time zone, p_actor_id uuid) FROM anon, authenticated;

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

-- WHY: every signed-in user needs this topic, because branding renders for non-admins too.
DROP POLICY IF EXISTS "App settings topic all authenticated" ON realtime.messages;
CREATE POLICY "App settings topic all authenticated" ON realtime.messages
  FOR SELECT TO authenticated
  USING (realtime.topic() = 'app-settings-updates');

DROP POLICY IF EXISTS "Profile topic owner only" ON realtime.messages;
CREATE POLICY "Profile topic owner only" ON realtime.messages
  FOR SELECT TO authenticated
  USING (
    realtime.topic() = 'user:' || (SELECT auth.uid())::text || ':profile'
  );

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

DROP POLICY IF EXISTS "App settings topic anon" ON realtime.messages;
CREATE POLICY "App settings topic anon" ON realtime.messages
  FOR SELECT TO anon
  USING (realtime.topic() = 'app-settings-updates');

DROP POLICY IF EXISTS "Legal pages topic public" ON realtime.messages;
CREATE POLICY "Legal pages topic public" ON realtime.messages
  FOR SELECT TO anon, authenticated
  USING (realtime.topic() = 'legal-pages-updates');
