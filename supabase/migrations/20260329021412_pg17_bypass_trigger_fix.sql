-- ============================================================
-- PG17 compatibility: replace set_config('role', ...) with custom GUC
-- PostgreSQL 17 restricts set_config('role', ...) inside SECURITY DEFINER.
-- Use app.bypass_trigger custom GUC instead.
-- Risk: MODERATE (replaces trigger function + 4 RPC functions)
-- ============================================================

-- 1. Update protect_profile_fields trigger to also check custom GUC
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  -- Bypass for service_role (direct DB access) or app-level RPC bypass
  IF current_setting('role', true) = 'service_role'
     OR current_setting('app.bypass_trigger', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'Cannot change email via direct update'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.app_role IS DISTINCT FROM OLD.app_role THEN
    RAISE EXCEPTION 'Cannot change app_role'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.org_role IS DISTINCT FROM OLD.org_role THEN
    RAISE EXCEPTION 'Cannot change org_role'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'Cannot change organization_id'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Cannot change is_active'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.onboarding_completed_at IS DISTINCT FROM OLD.onboarding_completed_at THEN
    RAISE EXCEPTION 'Cannot change onboarding_completed_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot change created_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'Cannot change created_by'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

-- 2. Update admin RPCs to use custom GUC bypass
-- deactivate_my_account
CREATE OR REPLACE FUNCTION public.deactivate_my_account()
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  IF public.is_last_active_admin(v_uid) THEN
    RAISE EXCEPTION 'Cannot deactivate: you are the last active admin'
      USING ERRCODE = '42501';
  END IF;

  -- Custom GUC bypass (PG17 compatible, transaction-local)
  PERFORM set_config('app.bypass_trigger', 'true', true);

  UPDATE public.profiles
  SET is_active       = false,
      deactivated_at  = now(),
      deactivated_by  = v_uid,
      updated_by      = v_uid
  WHERE id = v_uid
    AND is_active = true
    AND deleted_at IS NULL;

  PERFORM set_config('app.bypass_trigger', '', true);
END;
$$;

-- deactivate_user
CREATE OR REPLACE FUNCTION public.deactivate_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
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

  PERFORM set_config('app.bypass_trigger', '', true);
END;
$$;

-- reactivate_user
CREATE OR REPLACE FUNCTION public.reactivate_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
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

  PERFORM set_config('app.bypass_trigger', '', true);
END;
$$;

-- 3. Also fix update_member_role to use custom GUC (same issue, just not triggered yet)
-- Read current version first to preserve all logic
CREATE OR REPLACE FUNCTION public.update_member_role(
  p_user_id  uuid,
  p_new_role text,
  p_org_id   uuid
)
RETURNS json
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_old_role text;
  v_result   json;
BEGIN
  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Organization admin access required'
      USING ERRCODE = '42501';
  END IF;

  IF p_new_role NOT IN ('owner', 'admin', 'member') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: owner, admin, member', p_new_role
      USING ERRCODE = '22023';
  END IF;

  SELECT org_role INTO v_old_role
  FROM public.profiles
  WHERE id = p_user_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL;

  IF v_old_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_old_role = p_new_role THEN
    SELECT json_build_object(
      'id', p.id, 'email', p.email, 'org_role', p.org_role
    ) INTO v_result
    FROM public.profiles p
    WHERE p.id = p_user_id;
    RETURN v_result;
  END IF;

  -- Custom GUC bypass (PG17 compatible)
  PERFORM set_config('app.bypass_trigger', 'true', true);

  UPDATE public.profiles
  SET org_role   = p_new_role,
      updated_at = now(),
      updated_by = (SELECT auth.uid())
  WHERE id = p_user_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',       id,
    'email',    email,
    'org_role', org_role
  ) INTO v_result;

  PERFORM set_config('app.bypass_trigger', '', true);

  RETURN v_result;
END;
$$;
