-- Moves audit log writes for deactivate_user and reactivate_user inside each RPC
-- transaction, making them atomic with the UPDATE. If the audit insert fails, the
-- deactivation/reactivation rolls back. Eliminates the fire-and-forget server action
-- pattern that could produce untraced admin mutations.

CREATE OR REPLACE FUNCTION "public"."deactivate_user"("p_user_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Cannot deactivate yourself. Use account settings instead.'
      USING ERRCODE = '42501';
  END IF;

  IF public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot deactivate the last active admin'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.bypass_trigger', 'true', true);

  UPDATE public.profiles
  SET is_active       = false,
      deactivated_at  = now(),
      deactivated_by  = (SELECT auth.uid()),
      updated_by      = (SELECT auth.uid())
  WHERE id = p_user_id
    AND is_active = true
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    PERFORM set_config('app.bypass_trigger', '', true);
    RAISE EXCEPTION 'User not found or already deactivated'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM public.log_audit_event(
    p_user_id     := (SELECT auth.uid()),
    p_action      := 'user.deactivated',
    p_entity_type := 'user',
    p_entity_id   := p_user_id::text,
    p_before_data := '{"is_active": true}'::jsonb,
    p_after_data  := '{"is_active": false}'::jsonb
  );

  PERFORM set_config('app.bypass_trigger', '', true);
END;
$$;

ALTER FUNCTION "public"."deactivate_user"("p_user_id" "uuid") OWNER TO "postgres";

COMMENT ON FUNCTION "public"."deactivate_user"("p_user_id" "uuid") IS 'Admin deactivates a user. Blocks self-deactivation and last-admin removal. Emits audit log atomically within the same transaction. SECURITY DEFINER with set_config bypass for is_active.';


CREATE OR REPLACE FUNCTION "public"."reactivate_user"("p_user_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.bypass_trigger', 'true', true);

  UPDATE public.profiles
  SET is_active       = true,
      deactivated_at  = NULL,
      deactivated_by  = NULL,
      updated_by      = (SELECT auth.uid())
  WHERE id = p_user_id
    AND is_active = false
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    PERFORM set_config('app.bypass_trigger', '', true);
    RAISE EXCEPTION 'User not found or already active'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM public.log_audit_event(
    p_user_id     := (SELECT auth.uid()),
    p_action      := 'user.reactivated',
    p_entity_type := 'user',
    p_entity_id   := p_user_id::text,
    p_before_data := '{"is_active": false}'::jsonb,
    p_after_data  := '{"is_active": true}'::jsonb
  );

  PERFORM set_config('app.bypass_trigger', '', true);
END;
$$;

ALTER FUNCTION "public"."reactivate_user"("p_user_id" "uuid") OWNER TO "postgres";

COMMENT ON FUNCTION "public"."reactivate_user"("p_user_id" "uuid") IS 'Admin reactivates a deactivated user. Clears deactivated_at and deactivated_by. Emits audit log atomically within the same transaction. SECURITY DEFINER with set_config bypass for is_active.';
