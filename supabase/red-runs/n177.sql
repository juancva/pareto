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
