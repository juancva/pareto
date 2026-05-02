-- Encapsulate user_files mutations behind RPCs (RPC-first per supabase rule).
--
-- Background: apps/web/lib/storage/file-actions.ts called supabase.from("user_files")
-- directly (5 violations). Forks would inherit the anti-pattern. These RPCs
-- replace the direct table access with SECURITY DEFINER functions that enforce
-- ownership, idempotency, and produce structured json envelopes.
--
-- Audit logging is NOT done inside these RPCs: it stays in the server action
-- via logAudit() (the canonical Blueprint pattern, matches upsert_legal_page
-- and other admin RPCs). The RPCs return enough data for the caller to log.
--
-- Functions:
--   create_user_file       -> inserts unconfirmed tracking row, returns file_id
--   confirm_user_file      -> idempotent: re-confirm same entity returns ok
--   soft_delete_user_file  -> sets deleted_at/deleted_by, returns bucket+path
--                             so the caller can clean Storage.

BEGIN;

-- ============================================================
-- create_user_file
-- ============================================================
CREATE OR REPLACE FUNCTION public.create_user_file(
  p_bucket        text,
  p_storage_path  text,
  p_file_name     text,
  p_file_size     bigint,
  p_mime_type     text,
  p_entity_type   text DEFAULT NULL
) RETURNS json
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_uid     uuid;
  v_file_id uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  IF p_bucket IS NULL OR length(trim(p_bucket)) = 0 THEN
    RAISE EXCEPTION 'bucket is required'
      USING ERRCODE = '22023';
  END IF;
  IF p_storage_path IS NULL OR length(trim(p_storage_path)) = 0 THEN
    RAISE EXCEPTION 'storage_path is required'
      USING ERRCODE = '22023';
  END IF;
  IF p_file_name IS NULL OR length(trim(p_file_name)) = 0 THEN
    RAISE EXCEPTION 'file_name is required'
      USING ERRCODE = '22023';
  END IF;
  IF p_file_size IS NULL OR p_file_size <= 0 THEN
    RAISE EXCEPTION 'file_size must be positive'
      USING ERRCODE = '22023';
  END IF;
  IF p_mime_type IS NULL OR length(trim(p_mime_type)) = 0 THEN
    RAISE EXCEPTION 'mime_type is required'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.user_files (
    user_id,
    bucket,
    storage_path,
    file_name,
    file_size,
    mime_type,
    entity_type,
    is_confirmed,
    created_by,
    updated_by
  ) VALUES (
    v_uid,
    p_bucket,
    p_storage_path,
    p_file_name,
    p_file_size,
    p_mime_type,
    p_entity_type,
    false,
    v_uid,
    v_uid
  )
  RETURNING id INTO v_file_id;

  RETURN json_build_object('file_id', v_file_id);
END;
$$;

ALTER FUNCTION public.create_user_file(text, text, text, bigint, text, text)
  OWNER TO postgres;

COMMENT ON FUNCTION public.create_user_file(text, text, text, bigint, text, text) IS
  'Creates an unconfirmed user_files tracking row owned by the caller. Returns {file_id}. Consumer: apps/web/lib/storage/file-actions.ts.';

-- ============================================================
-- confirm_user_file
-- ============================================================
CREATE OR REPLACE FUNCTION public.confirm_user_file(
  p_file_id     uuid,
  p_entity_type text,
  p_entity_id   uuid
) RETURNS json
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_uid          uuid;
  v_owner        uuid;
  v_confirmed    boolean;
  v_existing_et  text;
  v_existing_eid uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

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

  -- Idempotent: same entity already confirmed -> short-circuit success
  IF v_confirmed = true
     AND v_existing_et = p_entity_type
     AND v_existing_eid IS NOT DISTINCT FROM p_entity_id
  THEN
    RETURN json_build_object('confirmed', true, 'was_idempotent', true);
  END IF;

  -- Different entity already confirmed -> conflict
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
$$;

ALTER FUNCTION public.confirm_user_file(uuid, text, uuid) OWNER TO postgres;

COMMENT ON FUNCTION public.confirm_user_file(uuid, text, uuid) IS
  'Confirms a previously created user_files row by linking it to an entity. Idempotent: re-confirming the same entity returns was_idempotent=true. Consumer: apps/web/lib/storage/file-actions.ts.';

-- ============================================================
-- soft_delete_user_file
-- ============================================================
CREATE OR REPLACE FUNCTION public.soft_delete_user_file(
  p_file_id uuid
) RETURNS json
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_uid     uuid;
  v_bucket  text;
  v_path    text;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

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
$$;

ALTER FUNCTION public.soft_delete_user_file(uuid) OWNER TO postgres;

COMMENT ON FUNCTION public.soft_delete_user_file(uuid) IS
  'Soft-deletes a user_files row owned by the caller. Returns the bucket and storage_path so the caller can remove the underlying Storage object. Consumer: apps/web/lib/storage/file-actions.ts.';

-- ============================================================
-- Grants: authenticated only (no anon, no public)
-- ============================================================
REVOKE ALL ON FUNCTION public.create_user_file(text, text, text, bigint, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_user_file(text, text, text, bigint, text, text)
  TO authenticated;

REVOKE ALL ON FUNCTION public.confirm_user_file(uuid, text, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_user_file(uuid, text, uuid)
  TO authenticated;

REVOKE ALL ON FUNCTION public.soft_delete_user_file(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.soft_delete_user_file(uuid)
  TO authenticated;

COMMIT;
