DROP POLICY "Authenticated users can view avatars" ON storage.objects;
CREATE POLICY "User or admin can list avatars" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (SELECT public.is_active_user())
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (SELECT public.is_admin())
    )
  );
