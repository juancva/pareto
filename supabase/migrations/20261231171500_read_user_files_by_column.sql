REVOKE SELECT ON public.user_files FROM authenticated;
GRANT SELECT (id, user_id, bucket, storage_path, file_name, file_size, mime_type, confirmed_at, created_at, updated_at, deleted_at)
  ON public.user_files TO authenticated;
