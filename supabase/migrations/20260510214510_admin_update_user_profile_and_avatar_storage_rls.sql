-- Migration: admin_update_user_profile RPC + avatar storage RLS for admin
--
-- Changes:
-- 1. New RPC public.admin_update_user_profile(p_user_id, p_first_name, p_last_name, p_avatar_url, p_clear_avatar)
--    - SECURITY DEFINER with app.bypass_trigger GUC (PG17-safe, ADR-0034)
--    - Wraps mutation in BEGIN/EXCEPTION/END for guaranteed GUC reset
--    - Admin-only (RAISES 42501 if not admin)
--    - Null semantics: only updates non-null params; p_clear_avatar=true forces avatar_url to NULL
--    - Consumer: apps/web/components/admin/edit-user-dialog.tsx
-- 2. Storage RLS for avatars bucket extended so admins can manage any avatar
--    (INSERT / UPDATE / DELETE policies recreated with OR public.is_admin())
--    INSERT and UPDATE WITH CHECK keep parity to prevent privilege escalation.


-- ============================================================================
-- 1. admin_update_user_profile RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION "public"."admin_update_user_profile"(
  "p_user_id" "uuid",
  "p_first_name" "text" DEFAULT NULL,
  "p_last_name" "text" DEFAULT NULL,
  "p_avatar_url" "text" DEFAULT NULL,
  "p_clear_avatar" boolean DEFAULT false
) RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_caller        uuid;
  v_exists        boolean;
  v_result        json;
BEGIN
  -- Admin guard
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden'
      USING ERRCODE = '42501';
  END IF;

  v_caller := (SELECT auth.uid());

  -- Validate target user exists
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id
      AND deleted_at IS NULL
  ) INTO v_exists;

  IF NOT v_exists THEN
    RAISE EXCEPTION 'user_not_found'
      USING ERRCODE = 'P0002';
  END IF;

  -- Bypass protect_profile_fields() trigger (PG17-safe, ADR-0034).
  -- Wrapped in BEGIN/EXCEPTION/END so the GUC is always reset, even if the
  -- UPDATE fails for any reason (constraint violation, trigger error, etc.).
  BEGIN
    PERFORM set_config('app.bypass_trigger', 'true', true);

    UPDATE public.profiles
    SET first_name = COALESCE(p_first_name, first_name),
        last_name  = COALESCE(p_last_name, last_name),
        avatar_url = CASE
                       WHEN p_clear_avatar THEN NULL
                       ELSE COALESCE(p_avatar_url, avatar_url)
                     END,
        updated_by = v_caller
    WHERE id = p_user_id
      AND deleted_at IS NULL
    RETURNING json_build_object(
      'id',         id,
      'first_name', first_name,
      'last_name',  last_name,
      'avatar_url', avatar_url,
      'updated_at', updated_at
    ) INTO v_result;

    PERFORM set_config('app.bypass_trigger', '', true);
  EXCEPTION WHEN OTHERS THEN
    -- Guaranteed GUC reset on any failure inside the mutation block
    PERFORM set_config('app.bypass_trigger', '', true);
    RAISE;
  END;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'user_not_found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;


ALTER FUNCTION "public"."admin_update_user_profile"(
  "p_user_id" "uuid",
  "p_first_name" "text",
  "p_last_name" "text",
  "p_avatar_url" "text",
  "p_clear_avatar" boolean
) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."admin_update_user_profile"(
  "p_user_id" "uuid",
  "p_first_name" "text",
  "p_last_name" "text",
  "p_avatar_url" "text",
  "p_clear_avatar" boolean
) IS 'Admin updates a user profile (first_name, last_name, avatar_url). Null params keep existing values; p_clear_avatar=true forces avatar_url to NULL. SECURITY DEFINER with app.bypass_trigger GUC (PG17-safe, ADR-0034). Wrapped in BEGIN/EXCEPTION/END for guaranteed GUC reset. Audit logging handled client-side. Consumer: apps/web/components/admin/edit-user-dialog.tsx';


REVOKE ALL ON FUNCTION "public"."admin_update_user_profile"(
  "p_user_id" "uuid",
  "p_first_name" "text",
  "p_last_name" "text",
  "p_avatar_url" "text",
  "p_clear_avatar" boolean
) FROM PUBLIC;

REVOKE ALL ON FUNCTION "public"."admin_update_user_profile"(
  "p_user_id" "uuid",
  "p_first_name" "text",
  "p_last_name" "text",
  "p_avatar_url" "text",
  "p_clear_avatar" boolean
) FROM "anon";

GRANT ALL ON FUNCTION "public"."admin_update_user_profile"(
  "p_user_id" "uuid",
  "p_first_name" "text",
  "p_last_name" "text",
  "p_avatar_url" "text",
  "p_clear_avatar" boolean
) TO "authenticated";

GRANT ALL ON FUNCTION "public"."admin_update_user_profile"(
  "p_user_id" "uuid",
  "p_first_name" "text",
  "p_last_name" "text",
  "p_avatar_url" "text",
  "p_clear_avatar" boolean
) TO "service_role";


-- ============================================================================
-- 2. Storage RLS: extend avatars bucket policies so admins can manage any avatar
-- ============================================================================

-- INSERT: user uploads own avatar OR admin uploads any avatar
DROP POLICY IF EXISTS "User can upload own avatar" ON "storage"."objects";

CREATE POLICY "User or admin can upload avatar" ON "storage"."objects"
  FOR INSERT
  WITH CHECK (
    "bucket_id" = 'avatars'
    AND (
      ("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() ))::text
      OR public.is_admin()
    )
  );

-- UPDATE: user updates own avatar OR admin updates any avatar
-- USING + WITH CHECK parity is mandatory (RLS policy rule, prevents privilege escalation).
DROP POLICY IF EXISTS "User can update own avatar" ON "storage"."objects";

CREATE POLICY "User or admin can update avatar" ON "storage"."objects"
  FOR UPDATE
  USING (
    "bucket_id" = 'avatars'
    AND (
      ("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() ))::text
      OR public.is_admin()
    )
  )
  WITH CHECK (
    "bucket_id" = 'avatars'
    AND (
      ("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() ))::text
      OR public.is_admin()
    )
  );

-- DELETE: user deletes own avatar OR admin deletes any avatar
DROP POLICY IF EXISTS "User can delete own avatar" ON "storage"."objects";

CREATE POLICY "User or admin can delete avatar" ON "storage"."objects"
  FOR DELETE
  USING (
    "bucket_id" = 'avatars'
    AND (
      ("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() ))::text
      OR public.is_admin()
    )
  );
