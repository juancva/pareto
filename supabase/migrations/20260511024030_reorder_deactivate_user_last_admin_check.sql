-- Reorder checks in deactivate_user so the last-active-admin guard fires
-- before the self-block. When both conditions apply (the caller is the
-- only active admin AND target == caller), the user now sees the real
-- reason ("Cannot deactivate the last active admin") instead of the
-- misleading "Use account settings instead" message.
--
-- Net change vs 20260510222619: only the self-block (p_user_id = auth.uid())
-- moves from position 2 to position 6. Relative order of all other checks
-- is preserved (is_admin -> lookup -> not_found -> no_change -> last_admin -> update).
--
-- Validated: is_admin() requires deactivated_at IS NULL; no consumer asserts
-- on the literal error message text; CREATE OR REPLACE preserves grants.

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

  -- Last-active-admin check fires BEFORE self-block so when both apply
  -- (caller is the only active admin and target == self), the informative
  -- error wins.
  IF public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot deactivate the last active admin'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Cannot deactivate yourself. Use account settings instead.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.bypass_trigger', 'true', true);

  UPDATE public.profiles
  SET is_active       = false,
      deactivated_at  = now(),
      deactivated_by  = (SELECT auth.uid()),
      updated_by      = (SELECT auth.uid())
  WHERE id = p_user_id;

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;

COMMENT ON FUNCTION "public"."deactivate_user"("uuid")
  IS 'Idempotent deactivate; returns {status, user_id}. Check order: admin, exists, no_change, last_admin, self, update. Self/last-admin order set in 20260511024030 so the most informative error wins when both apply.';
