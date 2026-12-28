ALTER POLICY "files_select" ON storage.objects
  USING (
    bucket_id = 'files'
    AND (storage.foldername(name))[1] = (SELECT public.get_my_actor_id())::text
    AND (SELECT public.is_active_user())
    AND EXISTS (
      SELECT 1
      FROM public.user_files AS file
      WHERE file.bucket = 'files'
        AND file.storage_path = objects.name
        AND file.user_id = (SELECT public.get_my_actor_id())
        AND file.deleted_at IS NULL
    )
  );

REVOKE EXECUTE ON FUNCTION public.get_all_legal_pages() FROM PUBLIC, anon;
