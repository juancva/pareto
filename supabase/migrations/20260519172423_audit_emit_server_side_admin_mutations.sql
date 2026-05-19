-- Pattern audit C4: move audit-log emission from client-side hooks to
-- server-side RPC for the 3 admin lifecycle mutations. The audit row now
-- inserts atomically with the UPDATE, so it cannot be lost when the user
-- closes the tab between the response and the React Query onSuccess callback.
--
-- Implementation choice: INSERT directly into public.audit_logs from inside
-- the SECURITY DEFINER RPC, instead of calling public.log_audit_event().
--
-- Why: log_audit_event has a defense-in-depth gate that rejects callers
-- whose session role is 'authenticated'. The gate is intended to block
-- direct forgery via Postgrest, but it also blocks legitimate SECURITY
-- DEFINER chains (because the gate uses current_setting('role'), which
-- reflects the session SET ROLE, not the function-owner identity).
-- Relaxing the gate would require a second signal that distinguishes
-- "called from a privileged SD chain" from "called directly", which
-- Postgres does not expose cleanly. The pragmatic alternative is to
-- skip the helper from SD callers and write the row directly: the RPCs
-- are already SECURITY DEFINER owned by postgres, so the INSERT respects
-- RLS via owner-bypass and the audit row is atomic with the UPDATE.
--
-- This also surfaces (separately, not fixed here) that admin_update_user_profile
-- silently relies on log_audit_event today and therefore does NOT actually
-- emit audit rows in production. That gap is filed for a follow-up audit;
-- this migration only handles the 3 lifecycle RPCs from C4.
--
-- ROLLBACK: re-CREATE the prior versions from
-- supabase/migrations/20260519015130_squashed_baseline.sql lines 665, 2076, 2710.

CREATE OR REPLACE FUNCTION "public"."deactivate_user"("p_user_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_current_state record;
  v_actor_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  v_actor_id := (SELECT auth.uid());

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

  IF p_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Cannot deactivate yourself. Use account settings instead.'
      USING ERRCODE = '42501';
  END IF;

  -- Narrow bypass: only the three columns this RPC mutates.
  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = false,
      deactivated_at  = now(),
      deactivated_by  = v_actor_id,
      updated_by      = v_actor_id
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  -- Atomic audit row, same transaction as the UPDATE. Direct INSERT (not
  -- log_audit_event) because the helper rejects authenticated session
  -- role even via SECURITY DEFINER chain. See migration header.
  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id)
  VALUES (v_actor_id, 'user.deactivated', 'user', p_user_id::text);

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;

COMMENT ON FUNCTION "public"."deactivate_user"("p_user_id" "uuid") IS 'Idempotent deactivate; returns {status, user_id}. Check order: admin, exists, no_change, last_admin, self, update. Narrow bypass for is_active,deactivated_at,deactivated_by per security-definer-trigger-bypass standard. Atomic audit emit (user.deactivated) on ok-status only via direct INSERT.';


CREATE OR REPLACE FUNCTION "public"."reactivate_user"("p_user_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_current_state record;
  v_actor_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  v_actor_id := (SELECT auth.uid());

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

  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = true,
      deactivated_at  = NULL,
      deactivated_by  = NULL,
      updated_by      = v_actor_id
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id)
  VALUES (v_actor_id, 'user.reactivated', 'user', p_user_id::text);

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;

COMMENT ON FUNCTION "public"."reactivate_user"("p_user_id" "uuid") IS 'Admin reactivates a deactivated user. Idempotent. Narrow bypass for is_active,deactivated_at,deactivated_by per security-definer-trigger-bypass standard. Atomic audit emit (user.reactivated) on ok-status only via direct INSERT.';


CREATE OR REPLACE FUNCTION "public"."update_user_app_role"("p_user_id" "uuid", "p_new_role" "text") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_old_role text;
  v_actor_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  IF p_new_role NOT IN ('admin', 'standard') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: admin, standard', p_new_role
      USING ERRCODE = '22023';
  END IF;

  v_actor_id := (SELECT auth.uid());

  IF p_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Cannot change your own role'
      USING ERRCODE = '42501';
  END IF;

  IF p_new_role = 'standard' AND public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot demote the last active admin'
      USING ERRCODE = '42501';
  END IF;

  SELECT app_role
  INTO v_old_role
  FROM public.profiles
  WHERE id = p_user_id
    AND deleted_at IS NULL;

  IF v_old_role IS NULL THEN
    RAISE EXCEPTION 'User not found'
      USING ERRCODE = 'P0002';
  END IF;

  -- Narrow bypass: app_role only. updated_by is not protected.
  PERFORM set_config('app.bypass_columns', 'app_role', true);

  UPDATE public.profiles
  SET app_role   = p_new_role,
      updated_by = v_actor_id
  WHERE id = p_user_id
    AND deleted_at IS NULL;

  PERFORM set_config('app.bypass_columns', '', true);

  -- Atomic audit emit only when the role actually changed.
  IF v_old_role IS DISTINCT FROM p_new_role THEN
    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
    VALUES (v_actor_id, 'user.role_changed', 'user', p_user_id::text,
            jsonb_build_object('app_role', v_old_role),
            jsonb_build_object('app_role', p_new_role));
  END IF;

  RETURN json_build_object('id', p_user_id, 'app_role', p_new_role);
END;
$$;

COMMENT ON FUNCTION "public"."update_user_app_role"("p_user_id" "uuid", "p_new_role" "text") IS 'Admin changes a user app_role. Blocks self-change and last-admin demotion. Narrow bypass for app_role only per security-definer-trigger-bypass standard. Atomic audit emit (user.role_changed) with before/after on actual change only via direct INSERT.';
