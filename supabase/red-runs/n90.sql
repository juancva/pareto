CREATE OR REPLACE FUNCTION public.get_leftover_uploads()
 RETURNS TABLE(bucket text, storage_path text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  RETURN QUERY
  SELECT f.bucket, f.storage_path
  FROM public.user_files f
  JOIN storage.objects o ON o.bucket_id = f.bucket AND o.name = f.storage_path
  WHERE f.deleted_at IS NOT NULL
  ORDER BY f.deleted_at
  LIMIT 1000;
END;
$function$;
