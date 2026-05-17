-- ROLLBACK: restore original bodies (no allowlist check) using CREATE OR REPLACE with bodies below.
-- create_user_file prior body: no entity_type allowlist (accepted any non-null text).
-- confirm_user_file prior body: no entity_type allowlist (only checked non-null/non-empty).

-- Adds an entity_type allowlist to create_user_file and confirm_user_file.
-- Defense in depth: closes the case where an authenticated caller invokes the RPC
-- directly (bypassing the Edge Function) with an arbitrary entity_type value.
-- ERRCODE 22023 = invalid_parameter_value (standard PostgreSQL code).
--
-- The allowlist is centralized in _is_valid_entity_type() so both RPCs (and any
-- future caller) reference one canonical set. Forks extend the boilerplate by
-- editing the helper rather than tracking down N inline IN-lists.

CREATE OR REPLACE FUNCTION "public"."_is_valid_entity_type"("p_value" "text")
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
-- SECURITY INVOKER (default): runs as calling user, correct for pure helpers.
-- search_path: pg_catalog first (standard for INVOKER), no pg_temp needed here
-- since IMMUTABLE sql functions cannot access temp objects.
SET "search_path" TO 'pg_catalog', 'public'
AS $$
  SELECT p_value IN (
    'general', 'documents', 'invoices', 'receipts', 'avatars', 'attachments'
  );
$$;

COMMENT ON FUNCTION "public"."_is_valid_entity_type"("p_value" "text") IS
  'Boilerplate allowlist for user_files.entity_type. Forks extend or replace this single function instead of tracking multiple inline IN-lists. NULL-in returns NULL; callers must handle NULL semantics explicitly.';

-- The two SECURITY DEFINER RPCs above call this helper at function-owner privilege.
-- Restrict direct invocation to authenticated + service_role only (consistent with callers).
REVOKE ALL ON FUNCTION "public"."_is_valid_entity_type"("text") FROM PUBLIC;
GRANT EXECUTE ON FUNCTION "public"."_is_valid_entity_type"("text") TO authenticated;
GRANT EXECUTE ON FUNCTION "public"."_is_valid_entity_type"("text") TO "service_role";


CREATE OR REPLACE FUNCTION "public"."create_user_file"(
  "p_bucket"       "text",
  "p_storage_path" "text",
  "p_file_name"    "text",
  "p_file_size"    bigint,
  "p_mime_type"    "text",
  "p_entity_type"  "text" DEFAULT NULL::"text"
) RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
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

  -- Allowlist: only accept known entity_type values (NULL is allowed for unlinked uploads).
  IF p_entity_type IS NOT NULL AND NOT public._is_valid_entity_type(p_entity_type) THEN
    RAISE EXCEPTION 'Invalid entity_type: %', p_entity_type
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


CREATE OR REPLACE FUNCTION "public"."confirm_user_file"(
  "p_file_id"    "uuid",
  "p_entity_type" "text",
  "p_entity_id"  "uuid"
) RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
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

  -- Allowlist: entity_type must be a known value (defense in depth against direct RPC callers).
  IF NOT public._is_valid_entity_type(p_entity_type) THEN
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
