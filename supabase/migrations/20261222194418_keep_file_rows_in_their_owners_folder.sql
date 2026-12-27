CREATE FUNCTION public.keep_file_in_owner_folder()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF NEW.bucket IN ('files', 'temp') AND starts_with(NEW.storage_path, NEW.user_id::text || '/') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'A file row must point at files or temp, inside the folder of its owner'
    USING ERRCODE = '23514';
END;
$function$;

REVOKE ALL ON FUNCTION public.keep_file_in_owner_folder() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.keep_file_in_owner_folder() IS 'A trigger and not a CHECK NOT VALID: Postgres evaluates a CHECK on every update of an old row, so one bad old row would stop the daily cleanup and the deletion of its user.';

CREATE TRIGGER keep_file_in_owner_folder
  BEFORE INSERT OR UPDATE OF user_id, bucket, storage_path ON public.user_files
  FOR EACH ROW
  EXECUTE FUNCTION public.keep_file_in_owner_folder();

-- replaces soft_delete_user_file from 20261222173735_block_writes_from_deactivated_users.sql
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
     AND bucket IN ('files', 'temp')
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
