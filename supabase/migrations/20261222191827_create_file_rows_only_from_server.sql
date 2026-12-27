DROP FUNCTION public.create_user_file(text, text, text, bigint, text, text);

-- replaces create_user_file from 20261222173735_block_writes_from_deactivated_users.sql
CREATE FUNCTION public.create_user_file(p_user_id uuid, p_bucket text, p_storage_path text, p_file_name text, p_file_size bigint, p_mime_type text, p_entity_type text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_file_id uuid;
BEGIN
  PERFORM public.assert_internal_role();

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_user_id
      AND deactivated_at IS NULL
      AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Account is deactivated' USING ERRCODE = '28000';
  END IF;

  INSERT INTO public.user_files (
    user_id, bucket, storage_path, file_name, file_size, mime_type,
    entity_type, created_by, updated_by
  ) VALUES (
    p_user_id, p_bucket, p_storage_path, p_file_name, p_file_size, p_mime_type,
    p_entity_type, p_user_id, p_user_id
  )
  RETURNING id INTO v_file_id;

  RETURN json_build_object('file_id', v_file_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.create_user_file(uuid, text, text, text, bigint, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_user_file(uuid, text, text, text, bigint, text, text) TO service_role;

COMMENT ON FUNCTION public.create_user_file(uuid, text, text, text, bigint, text, text) IS 'Registers a file as pending before its upload URL exists. Only the storage-create-upload-url function calls it, after it validates the bucket, type, size, name and path.';
