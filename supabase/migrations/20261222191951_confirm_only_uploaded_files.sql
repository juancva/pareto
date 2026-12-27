-- replaces confirm_user_file from 20261222173735_block_writes_from_deactivated_users.sql
CREATE OR REPLACE FUNCTION public.confirm_user_file(p_file_id uuid, p_entity_type text, p_entity_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid  uuid;
  v_file public.user_files;
BEGIN
  v_uid := public.require_active_user();

  IF p_file_id IS NULL THEN
    RAISE EXCEPTION 'file_id is required'
      USING ERRCODE = '22023';
  END IF;
  IF p_entity_type IS NULL OR length(trim(p_entity_type)) = 0 THEN
    RAISE EXCEPTION 'entity_type is required'
      USING ERRCODE = '22023';
  END IF;
  IF p_entity_id IS NULL THEN
    RAISE EXCEPTION 'entity_id is required'
      USING ERRCODE = '22023';
  END IF;

  IF NOT public.is_valid_entity_type(p_entity_type) THEN
    RAISE EXCEPTION 'Invalid entity_type: %', p_entity_type
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_file
    FROM public.user_files
    WHERE id = p_file_id
      AND deleted_at IS NULL
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'File not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_file.user_id <> v_uid THEN
    RAISE EXCEPTION 'You do not own this file'
      USING ERRCODE = '42501';
  END IF;

  IF v_file.is_confirmed THEN
    IF v_file.entity_type = p_entity_type AND v_file.entity_id = p_entity_id THEN
      RETURN json_build_object('confirmed', true, 'was_idempotent', true);
    END IF;
    RAISE EXCEPTION 'File already confirmed for a different entity'
      USING ERRCODE = '40001';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM storage.objects
    WHERE bucket_id = v_file.bucket
      AND name = v_file.storage_path
      AND (metadata ->> 'size')::bigint = v_file.file_size
      AND metadata ->> 'mimetype' = v_file.mime_type
  ) THEN
    RAISE EXCEPTION 'The stored object is missing or differs from the announced size or type'
      USING ERRCODE = '55000';
  END IF;

  UPDATE public.user_files
     SET is_confirmed = true,
         entity_type  = p_entity_type,
         entity_id    = p_entity_id,
         confirmed_at = now(),
         updated_by   = v_uid
   WHERE id = p_file_id;

  RETURN json_build_object('confirmed', true, 'was_idempotent', false);
END;
$function$;

COMMENT ON FUNCTION public.confirm_user_file(uuid, text, uuid) IS 'Turns a pending file of the caller into a ready one, linked to a record. Raises 55000 while storage does not hold an object of the announced size and type, and 40001 when the file is already linked to another record. The row lock makes two calls at once wait for each other.';
