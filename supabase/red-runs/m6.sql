CREATE OR REPLACE FUNCTION "public"."cleanup_orphan_user_files"() RETURNS TABLE("deleted_count" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_count int;
BEGIN
  WITH deleted AS (
    UPDATE public.user_files uf
       SET deleted_at = pg_catalog.now(),
           deleted_by = NULL
     WHERE uf.deleted_at IS NULL
       AND uf.is_confirmed = false
       AND uf.created_at < pg_catalog.now() - INTERVAL '24 hours'
    RETURNING uf.id
  )
  SELECT pg_catalog.count(*) INTO v_count FROM deleted;
  RETURN QUERY SELECT v_count;
END;
$$;
