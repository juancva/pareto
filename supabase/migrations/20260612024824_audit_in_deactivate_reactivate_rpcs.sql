-- Move the deactivate/reactivate audit row INTO the RPC transaction.
--
-- Gap (found while writing the admin RPC invariant suite, 2026-06-11):
-- deactivate_user / reactivate_user wrote NO audit row at the DB layer. The row
-- came from the web hook's fire-and-forget logAdminAction Server Action, so:
--   1. Calling the RPC directly through PostgREST left zero audit trail.
--   2. A failed/aborted Server Action lost the row silently (Promise<void>, never throws).
--   3. Mobile (or any non-web client) would have to re-implement the audit call.
-- Every other admin mutation RPC (admin_update_user_profile, update_user_app_role,
-- update_member_role) already writes its audit row atomically via direct INSERT
-- (NOT log_audit_event, whose role gate rejects authenticated callers; see
-- 20260525221021). This migration aligns the two stragglers with that pattern.
-- The web hook's duplicate client-side logAdminAction calls are removed in the
-- same change set.

CREATE OR REPLACE FUNCTION public.deactivate_user(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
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

  IF public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot deactivate the last active admin'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Cannot deactivate yourself. Use account settings instead.'
      USING ERRCODE = '42501';
  END IF;

  -- Narrow bypass: only the three columns this RPC mutates.
  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = false,
      deactivated_at  = now(),
      deactivated_by  = (SELECT auth.uid()),
      updated_by      = (SELECT auth.uid())
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  -- Direct INSERT (skips assert_internal_role gate which would reject authenticated
  -- callers). This RPC is SECURITY DEFINER owned by postgres, so INSERT privilege is
  -- held. Same transaction as the UPDATE: no deactivation without its audit row.
  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    (SELECT auth.uid()),
    'user.deactivated',
    'user',
    p_user_id::text,
    jsonb_build_object('is_active', true),
    jsonb_build_object('is_active', false)
  );

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;

COMMENT ON FUNCTION public.deactivate_user(uuid) IS
  'Idempotent deactivate; returns {status, user_id}. Check order: admin, exists, no_change, last_admin, self, update. Narrow bypass for is_active,deactivated_at,deactivated_by per security-definer-trigger-bypass standard. Audit row (user.deactivated) via DIRECT INSERT in the same transaction (2026-06-11; previously written client-side, skippable).';

CREATE OR REPLACE FUNCTION public.reactivate_user(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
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

  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = true,
      deactivated_at  = NULL,
      deactivated_by  = NULL,
      updated_by      = (SELECT auth.uid())
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  -- Direct INSERT, same transaction as the UPDATE (see deactivate_user above).
  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    (SELECT auth.uid()),
    'user.reactivated',
    'user',
    p_user_id::text,
    jsonb_build_object('is_active', false),
    jsonb_build_object('is_active', true)
  );

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;

COMMENT ON FUNCTION public.reactivate_user(uuid) IS
  'Admin reactivates a deactivated user. Idempotent. Narrow bypass for is_active,deactivated_at,deactivated_by per security-definer-trigger-bypass standard. Audit row (user.reactivated) via DIRECT INSERT in the same transaction (2026-06-11; previously written client-side, skippable).';
