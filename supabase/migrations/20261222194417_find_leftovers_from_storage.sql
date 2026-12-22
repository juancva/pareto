-- replaces get_leftover_uploads from 20261222192234_remove_leftover_uploads.sql
CREATE OR REPLACE FUNCTION public.get_leftover_uploads()
 RETURNS TABLE(bucket text, storage_path text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  RETURN QUERY
  SELECT o.bucket_id, o.name
  FROM storage.objects o
  LEFT JOIN (
    SELECT f.bucket, f.storage_path, bool_or(f.deleted_at IS NULL) AS is_live
    FROM public.user_files f
    GROUP BY f.bucket, f.storage_path
  ) file ON file.bucket = o.bucket_id AND file.storage_path = o.name
  LEFT JOIN auth.users u ON u.id::text = split_part(o.name, '/', 1)
  WHERE (
    o.bucket_id IN ('files', 'temp')
    AND COALESCE(NOT file.is_live, o.created_at < now() - INTERVAL '24 hours')
  ) OR (
    o.bucket_id = 'avatars'
    AND split_part(o.name, '/', 1) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    AND u.id IS NULL
    AND o.created_at < now() - INTERVAL '24 hours'
  )
  ORDER BY o.created_at
  LIMIT 1000;
END;
$function$;

COMMENT ON FUNCTION public.get_leftover_uploads() IS 'Objects that nobody uses: in files and temp, those of a deleted row at once and those without a row after 24 hours; in avatars, those of a user who no longer exists, after 24 hours. Starts from storage, so a row can protect an object but never point this job at another bucket. An object put in files or temp without a user_files row is removed. One batch of what the Storage API removes per request.';

COMMENT ON FUNCTION public.cleanup_orphan_user_files() IS 'Daily job: deletes the row of an upload that nobody confirmed in 24 hours, then asks the storage-remove-leftovers function to remove what get_leftover_uploads finds, because SQL cannot remove objects from storage.';
