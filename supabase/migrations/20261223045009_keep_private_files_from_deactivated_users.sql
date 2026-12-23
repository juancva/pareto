DROP POLICY user_files_select ON public.user_files;
CREATE POLICY user_files_select ON public.user_files
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND deleted_at IS NULL
    AND (SELECT public.is_active_user())
  );

DROP POLICY files_select ON storage.objects;
CREATE POLICY files_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'files'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND (SELECT public.is_active_user())
  );

DROP POLICY temp_select ON storage.objects;
CREATE POLICY temp_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'temp'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND (SELECT public.is_active_user())
  );
