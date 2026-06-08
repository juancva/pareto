-- Restore admin avatar storage RLS lost in post_squash_security_hardening (20260531011802).
--
-- Section C of that migration re-issued avatar INSERT/UPDATE/DELETE policies with
-- `TO authenticated` but copied predicates verbatim from the squashed baseline
-- (own-folder only). The admin OR public.is_admin() clause from migration
-- 20260510214510 was dropped, breaking Edit User avatar uploads (admin uploads to
-- target user's folder while authenticated as admin -> RLS 42501).
--
-- Predicates restored from 3483cbec; role gate `TO authenticated` kept from hardening.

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
