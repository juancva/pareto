-- Fix Pass-2 regression: update_user_app_role and update_member_role failed at runtime
-- when called from authenticated role.
--
-- Root cause: previous migration (20260524032436_audit_role_mutations.sql) added
--   PERFORM public.log_audit_event(...)
-- inside the two SECURITY DEFINER RPCs. log_audit_event invokes
-- assert_internal_role(p_allow_direct => true), which checks current_setting('role')
-- and rejects anything other than service_role/supabase_admin/postgres with
-- SQLSTATE 42501 ('service_role required').
--
-- SECURITY DEFINER changes CURRENT_USER (ownership view) but does NOT change the
-- session GUC 'role' set by SET LOCAL ROLE authenticated when PostgREST dispatches.
-- So the audit call always fails -> the entire admin role-update flow aborts.
--
-- Verified locally via psql with SET LOCAL ROLE authenticated.
--
-- Fix: replace PERFORM log_audit_event(...) with a direct INSERT into audit_logs.
-- These RPCs are SECURITY DEFINER owned by postgres, so they have INSERT
-- privilege on audit_logs (append-only trigger only blocks UPDATE/DELETE).
-- This skips the role gate entirely while keeping the audit trail intact.
--
-- See docs/decisions/0101 + slice1_auth_hardening for the assert_internal_role
-- contract.

-- ── update_user_app_role ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_caller_id           uuid := (SELECT auth.uid());
  v_target_current_role text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  IF p_new_role NOT IN ('admin', 'standard') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: admin, standard', p_new_role
      USING ERRCODE = '22023';
  END IF;

  IF p_user_id = v_caller_id THEN
    RAISE EXCEPTION 'Cannot change your own role' USING ERRCODE = '42501';
  END IF;

  IF p_new_role = 'standard' AND public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot demote the last active admin' USING ERRCODE = '42501';
  END IF;

  -- Lock + read for FOR UPDATE consistency (avoids before/after race with concurrent admin).
  SELECT app_role INTO v_target_current_role
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF v_target_current_role IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;

  -- Narrow bypass: app_role only.
  PERFORM set_config('app.bypass_columns', 'app_role', true);

  UPDATE public.profiles
  SET app_role   = p_new_role,
      updated_by = v_caller_id
  WHERE id = p_user_id AND deleted_at IS NULL;

  PERFORM set_config('app.bypass_columns', '', true);

  -- Direct INSERT (skips assert_internal_role gate which would reject authenticated callers).
  -- This RPC is SECURITY DEFINER owned by postgres, so INSERT privilege is held.
  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    p_user_id,
    'profile.app_role.update',
    'profiles',
    p_user_id::text,
    jsonb_build_object('app_role', v_target_current_role, 'changed_by', v_caller_id),
    jsonb_build_object('app_role', p_new_role)
  );

  RETURN json_build_object('id', p_user_id, 'app_role', p_new_role);
END;
$$;

-- ── update_member_role ──────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_caller_id           uuid := (SELECT auth.uid());
  v_caller_org_role     text;
  v_target_current_role text;
  v_result              json;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF p_new_role NOT IN ('owner', 'admin', 'member') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: owner, admin, member', p_new_role
      USING ERRCODE = '22023';
  END IF;

  SELECT org_role INTO v_caller_org_role
  FROM public.profiles
  WHERE id = v_caller_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL;

  IF v_caller_org_role IS NULL OR v_caller_org_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  IF p_user_id = v_caller_id THEN
    RAISE EXCEPTION 'Cannot change your own role' USING ERRCODE = '42501';
  END IF;

  IF p_new_role = 'owner' AND v_caller_org_role <> 'owner' THEN
    RAISE EXCEPTION 'Only owners can promote to owner' USING ERRCODE = '42501';
  END IF;

  SELECT org_role INTO v_target_current_role
  FROM public.profiles
  WHERE id = p_user_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF v_target_current_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF v_target_current_role = 'owner' AND p_new_role != 'owner' THEN
    IF (
      SELECT count(*)
      FROM public.profiles
      WHERE organization_id = p_org_id
        AND org_role = 'owner'
        AND deleted_at IS NULL
        AND deactivated_at IS NULL
    ) <= 1 THEN
      RAISE EXCEPTION 'Cannot demote the last owner in an organization'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- No-op early return.
  IF v_target_current_role = p_new_role THEN
    RETURN json_build_object(
      'id',              p_user_id,
      'org_role',        p_new_role,
      'organization_id', p_org_id
    );
  END IF;

  PERFORM set_config('app.bypass_columns', 'org_role', true);

  UPDATE public.profiles
  SET org_role   = p_new_role,
      updated_at = now(),
      updated_by = v_caller_id
  WHERE id = p_user_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',              id,
    'org_role',        org_role,
    'organization_id', organization_id
  ) INTO v_result;

  PERFORM set_config('app.bypass_columns', '', true);

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Failed to update role' USING ERRCODE = 'P0002';
  END IF;

  -- Direct INSERT, see update_user_app_role for rationale.
  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    p_user_id,
    'profile.org_role.update',
    'profiles',
    p_user_id::text,
    jsonb_build_object('org_role', v_target_current_role, 'changed_by', v_caller_id, 'org_id', p_org_id),
    jsonb_build_object('org_role', p_new_role)
  );

  RETURN v_result;
END;
$$;

-- Documentation: explain why direct INSERT instead of log_audit_event.
COMMENT ON FUNCTION public.update_user_app_role(uuid, text) IS
  'Updates a user app_role and writes an audit_logs row directly. NOT via log_audit_event, because that helper''s role gate rejects authenticated callers (the role mutation happens through PostgREST with session role=authenticated, which DEFINER does not change). Pass-2 review-loop regression fix 2026-05-23.';

COMMENT ON FUNCTION public.update_member_role(uuid, text, uuid) IS
  'Updates a user org_role within an organization and writes an audit_logs row directly. NOT via log_audit_event (same reason as update_user_app_role). No-op path does not emit audit row (intentional).';
