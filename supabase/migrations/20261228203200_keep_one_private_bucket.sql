DROP FUNCTION public.confirm_user_file(uuid, text, uuid);

-- replaces confirm_user_file from 20261227122800_hide_other_users_files_on_confirmation.sql
CREATE OR REPLACE FUNCTION public.confirm_user_file(p_file_id uuid)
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

  SELECT * INTO v_file
    FROM public.user_files
    WHERE id = p_file_id
      AND user_id = v_uid
      AND deleted_at IS NULL
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'File not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_file.is_confirmed THEN
    RETURN json_build_object('confirmed', true, 'was_idempotent', true);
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
         confirmed_at = now(),
         updated_by   = v_uid
   WHERE id = p_file_id;

  RETURN json_build_object('confirmed', true, 'was_idempotent', false);
END;
$function$;

REVOKE ALL ON FUNCTION public.confirm_user_file(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.confirm_user_file(uuid) TO authenticated, service_role;
COMMENT ON FUNCTION public.confirm_user_file(uuid) IS
  'Turns a pending file of the caller into a ready one. Raises 55000 while storage does not hold an object of the announced size and type. The row lock makes two calls at once wait for each other.';

DROP FUNCTION public.create_user_file(uuid, text, text, text, bigint, text, text);

-- replaces create_user_file from 20261222191827_create_file_rows_only_from_server.sql
CREATE OR REPLACE FUNCTION public.create_user_file(p_user_id uuid, p_storage_path text, p_file_name text, p_file_size bigint, p_mime_type text)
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
    user_id, storage_path, file_name, file_size, mime_type,
    created_by, updated_by
  ) VALUES (
    p_user_id, p_storage_path, p_file_name, p_file_size, p_mime_type,
    p_user_id, p_user_id
  )
  RETURNING id INTO v_file_id;

  RETURN json_build_object('file_id', v_file_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.create_user_file(uuid, text, text, bigint, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_user_file(uuid, text, text, bigint, text) TO service_role;
COMMENT ON FUNCTION public.create_user_file(uuid, text, text, bigint, text) IS
  'Registers a file as pending before its upload URL exists. Only the storage-create-upload-url function calls it, after it validates the type, size, name and path.';

-- replaces keep_file_in_owner_folder from 20261222194418_keep_file_rows_in_their_owners_folder.sql
CREATE OR REPLACE FUNCTION public.keep_file_in_owner_folder()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF starts_with(NEW.storage_path, NEW.user_id::text || '/') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'A file row must point inside the folder of its owner'
    USING ERRCODE = '23514';
END;
$function$;

-- replaces soft_delete_user_file from 20261222194418_keep_file_rows_in_their_owners_folder.sql
CREATE OR REPLACE FUNCTION public.soft_delete_user_file(p_file_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid     uuid;
  v_bucket  text;
  v_path    text;
BEGIN
  v_uid := public.require_active_user();

  IF p_file_id IS NULL THEN
    RAISE EXCEPTION 'file_id is required'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.user_files
     SET deleted_at = now(),
         deleted_by = v_uid,
         updated_by = v_uid
   WHERE id = p_file_id
     AND user_id = v_uid
     AND deleted_at IS NULL
     AND starts_with(storage_path, v_uid::text || '/')
  RETURNING bucket, storage_path
    INTO v_bucket, v_path;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'File not found, not owned by caller, or already deleted'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN json_build_object(
    'deleted',      true,
    'bucket',       v_bucket,
    'storage_path', v_path
  );
END;
$function$;

-- replaces get_leftover_uploads from 20261227035001_resolve_the_app_actor.sql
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
  LEFT JOIN public.profiles p ON p.id = CASE
    WHEN pg_input_is_valid(split_part(o.name, '/', 1), 'uuid') THEN split_part(o.name, '/', 1)::uuid END
  WHERE (
    o.bucket_id = 'files'
    AND COALESCE(NOT file.is_live, o.created_at < now() - INTERVAL '24 hours')
  ) OR (
    o.bucket_id = 'avatars'
    AND split_part(o.name, '/', 1) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    AND position(o.name IN COALESCE(p.avatar_url, '')) = 0
    AND o.created_at < now() - INTERVAL '24 hours'
  )
  ORDER BY o.created_at
  LIMIT 1000;
END;
$function$;

DROP INDEX public.idx_user_files_entity;
ALTER TABLE public.user_files DROP COLUMN entity_type, DROP COLUMN entity_id;
DROP FUNCTION public.is_valid_entity_type(text);

ALTER TABLE public.user_files DROP CONSTRAINT chk_user_files_bucket;
ALTER TABLE public.user_files ADD CONSTRAINT chk_user_files_bucket CHECK (bucket = 'files');

DROP POLICY temp_select ON storage.objects;
SELECT set_config('storage.allow_delete_query', 'true', true);
DELETE FROM storage.buckets WHERE id = 'temp';
