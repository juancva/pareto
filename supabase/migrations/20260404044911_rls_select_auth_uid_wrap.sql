-- Wrap bare auth.uid() calls in (SELECT auth.uid()) for RLS performance.
-- Bare auth.uid() is re-evaluated per row; the subquery form is evaluated once per statement.
-- ADR-0011 mandates (SELECT auth.uid()) for all RLS policies.
--
-- Affected: 4 policies on notifications, user_consents; 3 on storage.objects (avatars).

-- ============================================================
-- 1. notifications: notifications_select_own
-- ============================================================
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own" ON public.notifications
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

-- ============================================================
-- 2. notifications: notifications_update_own
-- ============================================================
DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own" ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- ============================================================
-- 3. user_consents: users_read_own_consents
-- ============================================================
DROP POLICY IF EXISTS "users_read_own_consents" ON public.user_consents;
CREATE POLICY "users_read_own_consents" ON public.user_consents
  FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

-- ============================================================
-- 4. user_consents: users_insert_own_consents
-- ============================================================
DROP POLICY IF EXISTS "users_insert_own_consents" ON public.user_consents;
CREATE POLICY "users_insert_own_consents" ON public.user_consents
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- ============================================================
-- 5. storage.objects (avatars): User can upload own avatar
-- ============================================================
DROP POLICY IF EXISTS "User can upload own avatar" ON storage.objects;
CREATE POLICY "User can upload own avatar" ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

-- ============================================================
-- 6. storage.objects (avatars): User can update own avatar
-- ============================================================
DROP POLICY IF EXISTS "User can update own avatar" ON storage.objects;
CREATE POLICY "User can update own avatar" ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

-- ============================================================
-- 7. storage.objects (avatars): User can delete own avatar
-- ============================================================
DROP POLICY IF EXISTS "User can delete own avatar" ON storage.objects;
CREATE POLICY "User can delete own avatar" ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
