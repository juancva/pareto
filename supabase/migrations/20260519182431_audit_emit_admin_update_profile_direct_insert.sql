-- Pattern audit follow-up from C4: fix admin_update_user_profile's audit emit.
--
-- The RPC was authored to emit a `user.profile_updated` audit row via
-- log_audit_event(...). In practice this PERFORM always raised
-- 'service_role required' because log_audit_event gates session role
-- 'authenticated', and the exception aborted the whole RPC (no row
-- updated, no audit row, just a 500 to the client). The hook caller
-- has been treating the failure as a generic error since shipment.
--
-- Fix mirrors the pattern applied to deactivate/reactivate/role-change
-- in migration 20260519172423: skip the helper and INSERT directly into
-- public.audit_logs from inside the SECURITY DEFINER body. The RPC owns
-- the trust; RLS respects table-owner bypass; the row is atomic with
-- the UPDATE.
--
-- ROLLBACK: re-CREATE the prior version from
-- supabase/migrations/20260519015130_squashed_baseline.sql at the
-- admin_update_user_profile entry. The pre-existing behavior was
-- "RPC fails with 500", so rolling back is not a UX regression — it
-- simply restores the pre-existing bug.

CREATE OR REPLACE FUNCTION "public"."admin_update_user_profile"("p_user_id" "uuid", "p_first_name" "text" DEFAULT NULL::"text", "p_last_name" "text" DEFAULT NULL::"text", "p_avatar_url" "text" DEFAULT NULL::"text", "p_clear_avatar" boolean DEFAULT false) RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_actor_id    uuid;
  v_before      public.profiles;
  v_after       public.profiles;
  v_before_data jsonb;
  v_after_data  jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_actor_id := auth.uid();

  SELECT * INTO v_before
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- No bypass: none of (first_name, last_name, avatar_url, updated_at) is
  -- a protected column on profiles.
  UPDATE public.profiles
     SET first_name = COALESCE(p_first_name, first_name),
         last_name  = COALESCE(p_last_name,  last_name),
         avatar_url = CASE
                        WHEN p_clear_avatar THEN NULL
                        ELSE COALESCE(p_avatar_url, avatar_url)
                      END,
         updated_at = now()
   WHERE id = p_user_id
   RETURNING * INTO v_after;

  IF v_after.id IS NULL THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002', HINT = 'profile_update_no_rows';
  END IF;

  -- Audit only the fields that actually changed.
  v_before_data := '{}'::jsonb;
  v_after_data  := '{}'::jsonb;

  IF v_before.first_name IS DISTINCT FROM v_after.first_name THEN
    v_before_data := v_before_data || jsonb_build_object('first_name', v_before.first_name);
    v_after_data  := v_after_data  || jsonb_build_object('first_name', v_after.first_name);
  END IF;

  IF v_before.last_name IS DISTINCT FROM v_after.last_name THEN
    v_before_data := v_before_data || jsonb_build_object('last_name', v_before.last_name);
    v_after_data  := v_after_data  || jsonb_build_object('last_name', v_after.last_name);
  END IF;

  IF v_before.avatar_url IS DISTINCT FROM v_after.avatar_url THEN
    v_before_data := v_before_data || jsonb_build_object('avatar_url', v_before.avatar_url);
    v_after_data  := v_after_data  || jsonb_build_object('avatar_url', v_after.avatar_url);
  END IF;

  IF v_after_data <> '{}'::jsonb THEN
    -- Direct INSERT (not log_audit_event) for the same reason documented
    -- in migration 20260519172423.
    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
    VALUES (v_actor_id, 'user.profile_updated', 'user', p_user_id::text, v_before_data, v_after_data);
  END IF;

  RETURN json_build_object(
    'id',         v_after.id,
    'first_name', v_after.first_name,
    'last_name',  v_after.last_name,
    'avatar_url', v_after.avatar_url,
    'updated_at', v_after.updated_at
  );
END;
$$;

COMMENT ON FUNCTION "public"."admin_update_user_profile"("p_user_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_avatar_url" "text", "p_clear_avatar" boolean) IS 'Admin edits another user profile (name/avatar). is_admin() guard, post-UPDATE null check (2026-05-14), atomic audit row via direct INSERT with before/after of changed fields only (was log_audit_event, fixed 2026-05-19 to escape the service_role gate). No trigger bypass: none of the mutated columns is protected.';
