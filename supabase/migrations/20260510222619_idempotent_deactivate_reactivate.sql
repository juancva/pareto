-- Makes deactivate_user and reactivate_user idempotent so stale UI clicks
-- (user already in target state) no longer raise P0002 (which local PostgREST
-- maps to 500). The RPCs now return a jsonb status the client can inspect.
--
-- Behavior:
--   { "status": "ok",        "user_id": "<uuid>" }   -- transition applied
--   { "status": "no_change", "user_id": "<uuid>" }   -- already in target state
--
-- Errors retained (still raised, mapped by PostgREST to 4xx):
--   42501 - access denied / self-deactivate / last admin

-- Return type changed from void to jsonb; DROP first (CREATE OR REPLACE cannot
-- alter return type).
DROP FUNCTION IF EXISTS "public"."deactivate_user"("uuid");
DROP FUNCTION IF EXISTS "public"."reactivate_user"("uuid");

CREATE OR REPLACE FUNCTION "public"."deactivate_user"("p_user_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_current_state record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Cannot deactivate yourself. Use account settings instead.'
      USING ERRCODE = '42501';
  END IF;

  SELECT id, is_active
  INTO v_current_state
  FROM public.profiles
  WHERE id = p_user_id
    AND deleted_at IS NULL;

  IF v_current_state.id IS NULL THEN
    RAISE EXCEPTION 'User not found'
      USING ERRCODE = '42501';
  END IF;

  IF v_current_state.is_active = false THEN
    RETURN jsonb_build_object('status', 'no_change', 'user_id', p_user_id);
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
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_trigger', '', true);

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;

ALTER FUNCTION "public"."deactivate_user"("p_user_id" "uuid") OWNER TO "postgres";

COMMENT ON FUNCTION "public"."deactivate_user"("p_user_id" "uuid") IS 'Admin deactivates a user. Idempotent: returns no_change if already deactivated. Blocks self-deactivation and last-admin removal (42501). SECURITY DEFINER with set_config bypass for is_active.';


CREATE OR REPLACE FUNCTION "public"."reactivate_user"("p_user_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_current_state record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  SELECT id, is_active
  INTO v_current_state
  FROM public.profiles
  WHERE id = p_user_id
    AND deleted_at IS NULL;

  IF v_current_state.id IS NULL THEN
    RAISE EXCEPTION 'User not found'
      USING ERRCODE = '42501';
  END IF;

  IF v_current_state.is_active = true THEN
    RETURN jsonb_build_object('status', 'no_change', 'user_id', p_user_id);
  END IF;

  PERFORM set_config('app.bypass_trigger', 'true', true);

  UPDATE public.profiles
  SET is_active       = true,
      deactivated_at  = NULL,
      deactivated_by  = NULL,
      updated_by      = (SELECT auth.uid())
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_trigger', '', true);

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;

ALTER FUNCTION "public"."reactivate_user"("p_user_id" "uuid") OWNER TO "postgres";

COMMENT ON FUNCTION "public"."reactivate_user"("p_user_id" "uuid") IS 'Admin reactivates a deactivated user. Idempotent: returns no_change if already active. Clears deactivated_at and deactivated_by. SECURITY DEFINER with set_config bypass for is_active.';

-- Re-apply GRANTs lost by DROP FUNCTION. anon is revoked explicitly because
-- REVOKE FROM PUBLIC does not affect grants inherited via specific roles.
REVOKE ALL ON FUNCTION "public"."deactivate_user"("p_user_id" "uuid") FROM PUBLIC;
REVOKE ALL ON FUNCTION "public"."deactivate_user"("p_user_id" "uuid") FROM "anon";
GRANT ALL ON FUNCTION "public"."deactivate_user"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."deactivate_user"("p_user_id" "uuid") TO "service_role";

REVOKE ALL ON FUNCTION "public"."reactivate_user"("p_user_id" "uuid") FROM PUBLIC;
REVOKE ALL ON FUNCTION "public"."reactivate_user"("p_user_id" "uuid") FROM "anon";
GRANT ALL ON FUNCTION "public"."reactivate_user"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."reactivate_user"("p_user_id" "uuid") TO "service_role";
