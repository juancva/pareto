CREATE OR REPLACE FUNCTION public.confirm_user_file(p_file_id uuid, p_entity_type text, p_entity_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid          uuid;
  v_owner        uuid;
  v_confirmed    boolean;
  v_existing_et  text;
  v_existing_eid uuid;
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

  SELECT user_id, is_confirmed, entity_type, entity_id
    INTO v_owner, v_confirmed, v_existing_et, v_existing_eid
    FROM public.user_files
    WHERE id = p_file_id
      AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'File not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_owner <> v_uid THEN
    RAISE EXCEPTION 'You do not own this file'
      USING ERRCODE = '42501';
  END IF;

  IF v_confirmed = true
     AND v_existing_et = p_entity_type
     AND v_existing_eid IS NOT DISTINCT FROM p_entity_id
  THEN
    RETURN json_build_object('confirmed', true, 'was_idempotent', true);
  END IF;

  IF v_confirmed = true THEN
    RAISE EXCEPTION 'File already confirmed for a different entity'
      USING ERRCODE = '40001';
  END IF;

  UPDATE public.user_files
     SET is_confirmed = true,
         entity_type  = p_entity_type,
         entity_id    = p_entity_id,
         confirmed_at = now(),
         updated_by   = v_uid
   WHERE id = p_file_id
     AND user_id = v_uid
     AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'File not found or not owned by caller'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN json_build_object('confirmed', true, 'was_idempotent', false);
END;
$function$;
