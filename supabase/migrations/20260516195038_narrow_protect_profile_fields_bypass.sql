-- Narrow protect_profile_fields() bypass from binary GUC to per-column allowlist.
--
-- Addresses security-findings P1 (still Open from 2026-05-13 / 2026-05-15):
--   rls:admin_update_user_profile:trigger_bypass_too_bro
--
-- Standard: agent-os/standards/supabase/security-definer-trigger-bypass.md
--   "SECURITY DEFINER does NOT bypass the PostgREST role GUC. Use
--    set_config with transaction-local scope. The function MUST have its
--    own authorization checks before the bypass (the trigger is
--    defense-in-depth, not the primary guard)."
--
-- Problem: app.bypass_trigger=true opens ALL protected columns
-- (email, app_role, org_role, organization_id, is_active, deactivated_at/by,
-- deleted_at/by, created_at/by). A future RPC bug that sets the GUC and then
-- updates the wrong column slips past every field protection silently.
--
-- Fix: replace binary GUC with app.bypass_columns comma-separated allowlist.
-- Each RPC declares exactly which columns it intends to mutate. The trigger
-- raises if any other protected column changes during the same UPDATE.
--
-- Migrations updated to use the narrow allowlist:
--   - deactivate_user             ('is_active,deactivated_at,deactivated_by')
--   - reactivate_user             ('is_active,deactivated_at,deactivated_by')
--   - update_member_role          ('org_role')
--   - update_user_app_role        ('app_role')
--
-- Vestigial bypasses removed (these RPCs never touched a protected column;
-- the bypass was over-cautious copy-paste):
--   - complete_onboarding         (writes onboarding_completed_at, updated_by;
--                                  neither protected since 20260507)
--   - admin_update_user_profile   (writes first_name, last_name, avatar_url,
--                                  updated_at; none protected)
--
-- Scope grep: 6 RPC definitions across 6 historical migrations all reference
-- the legacy GUC; this migration redefines the 4 that still need a bypass
-- (with the narrow allowlist) and the 2 that have a vestigial bypass (without).
-- Order of migration application ensures the latest version wins on db reset,
-- so the legacy bypass is fully retired in the final DB state.
--
-- Backwards compat: NONE. The old app.bypass_trigger GUC no longer bypasses.
-- Any caller that has not been updated in this migration will fail with 42501
-- on its UPDATE. Grepped apps/ and packages/ (no client sets this GUC directly).
--
-- CONTRACT for future protected columns: when adding a protected column to
-- public.profiles, you MUST (a) add an `IF NEW.colX IS DISTINCT FROM ...` block
-- to protect_profile_fields() below, AND (b) update every RPC that mutates it
-- to declare the column in app.bypass_columns. Skipping (a) silently exposes
-- the column. Skipping (b) breaks the RPC with 42501. Both failures are
-- caught by smoke-testing the RPC after the migration.

BEGIN;

-- ============================================================================
-- 1) Trigger function: per-column allowlist via app.bypass_columns
-- ============================================================================

CREATE OR REPLACE FUNCTION public.protect_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_allowed text[] := COALESCE(
    string_to_array(NULLIF(current_setting('app.bypass_columns', true), ''), ','),
    '{}'::text[]
  );
BEGIN
  -- service_role retains unconditional bypass (direct DB access, seed scripts).
  IF current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Per-column gate. Each protected field only raises if changed AND not
  -- declared in app.bypass_columns by the calling RPC. This eliminates the
  -- "one toggle opens everything" class of bug.
  IF NEW.email IS DISTINCT FROM OLD.email
     AND NOT ('email' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change email via direct update'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.app_role IS DISTINCT FROM OLD.app_role
     AND NOT ('app_role' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change app_role'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.org_role IS DISTINCT FROM OLD.org_role
     AND NOT ('org_role' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change org_role'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
     AND NOT ('organization_id' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change organization_id'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.is_active IS DISTINCT FROM OLD.is_active
     AND NOT ('is_active' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change is_active'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deactivated_at IS DISTINCT FROM OLD.deactivated_at
     AND NOT ('deactivated_at' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deactivated_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deactivated_by IS DISTINCT FROM OLD.deactivated_by
     AND NOT ('deactivated_by' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deactivated_by'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     AND NOT ('deleted_at' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deleted_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deleted_by IS DISTINCT FROM OLD.deleted_by
     AND NOT ('deleted_by' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deleted_by'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at
     AND NOT ('created_at' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change created_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_by IS DISTINCT FROM OLD.created_by
     AND NOT ('created_by' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change created_by'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.protect_profile_fields() IS
  'Prevents non-service-role callers from modifying protected fields on profiles. Bypass via app.bypass_columns GUC (comma-separated column allowlist), set by individual RPCs for the narrow scope they need (per agent-os/standards/supabase/security-definer-trigger-bypass). MAINTAINER CONTRACT: when adding a new protected column to public.profiles, add an IF block here AND update every RPC that mutates it to declare the column in app.bypass_columns. Skipping the first silently exposes the column; skipping the second breaks the RPC with 42501.';


-- ============================================================================
-- 2) RPCs with legitimate narrow bypass: declare exact columns needed
-- ============================================================================

-- deactivate_user: needs is_active + deactivated_at + deactivated_by
CREATE OR REPLACE FUNCTION public.deactivate_user(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_temp', 'pg_catalog', 'public'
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

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;

COMMENT ON FUNCTION public.deactivate_user(uuid) IS
  'Idempotent deactivate; returns {status, user_id}. Check order: admin, exists, no_change, last_admin, self, update. Narrow bypass for is_active,deactivated_at,deactivated_by per security-definer-trigger-bypass standard.';


-- reactivate_user: same three columns
CREATE OR REPLACE FUNCTION public.reactivate_user(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_temp', 'pg_catalog', 'public'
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

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;

COMMENT ON FUNCTION public.reactivate_user(uuid) IS
  'Admin reactivates a deactivated user. Idempotent. Narrow bypass for is_active,deactivated_at,deactivated_by per security-definer-trigger-bypass standard.';


-- update_user_app_role: only app_role
CREATE OR REPLACE FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_temp', 'pg_catalog', 'public'
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  IF p_new_role NOT IN ('admin', 'standard') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: admin, standard', p_new_role
      USING ERRCODE = '22023';
  END IF;

  IF p_user_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Cannot change your own role'
      USING ERRCODE = '42501';
  END IF;

  IF p_new_role = 'standard' AND public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot demote the last active admin'
      USING ERRCODE = '42501';
  END IF;

  -- Narrow bypass: app_role only. updated_by is not protected.
  PERFORM set_config('app.bypass_columns', 'app_role', true);

  UPDATE public.profiles
  SET app_role   = p_new_role,
      updated_by = (SELECT auth.uid())
  WHERE id = p_user_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    PERFORM set_config('app.bypass_columns', '', true);
    RAISE EXCEPTION 'User not found'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM set_config('app.bypass_columns', '', true);

  RETURN json_build_object('id', p_user_id, 'app_role', p_new_role);
END;
$$;

COMMENT ON FUNCTION public.update_user_app_role(uuid, text) IS
  'Admin changes a user app_role. Blocks self-change and last-admin demotion. Narrow bypass for app_role only per security-definer-trigger-bypass standard.';


-- update_member_role: only org_role
-- Re-declare the full body to keep last-owner guard and current_role lookup.
CREATE OR REPLACE FUNCTION public.update_member_role(
  p_user_id uuid,
  p_new_role text,
  p_org_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_caller_id uuid := (SELECT auth.uid());
  v_caller_org_role text;
  v_target_current_role text;
  v_result json;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF p_new_role NOT IN ('owner', 'admin', 'member') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: owner, admin, member', p_new_role
      USING ERRCODE = '22023';
  END IF;

  -- Caller must belong to the same org and have an admin/owner role there.
  SELECT org_role INTO v_caller_org_role
  FROM public.profiles
  WHERE id = v_caller_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL;

  IF v_caller_org_role IS NULL OR v_caller_org_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  -- Self-change prevention.
  IF p_user_id = v_caller_id THEN
    RAISE EXCEPTION 'Cannot change your own role' USING ERRCODE = '42501';
  END IF;

  -- Only owners can promote to owner.
  IF p_new_role = 'owner' AND v_caller_org_role <> 'owner' THEN
    RAISE EXCEPTION 'Only owners can promote to owner' USING ERRCODE = '42501';
  END IF;

  -- Lock target row + read current role.
  SELECT org_role INTO v_target_current_role
  FROM public.profiles
  WHERE id = p_user_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF v_target_current_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  -- Last-owner guard: cannot demote the last owner.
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

  -- Narrow bypass: org_role only.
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

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.update_member_role(uuid, text, uuid) IS
  'Changes a member org-level role. Self-demotion guard, last-owner guard, owner-only escalation. Narrow bypass for org_role only per security-definer-trigger-bypass standard.';


-- ============================================================================
-- 3) RPCs with vestigial bypass: remove set_config calls entirely
-- ============================================================================

-- complete_onboarding: writes onboarding_completed_at and updated_by, neither
-- protected by the current trigger (onboarding_completed_at removed from
-- protection list in 20260507154906). Bypass was over-cautious copy-paste.
CREATE OR REPLACE FUNCTION public.complete_onboarding()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  -- Idempotent: if already completed, do nothing.
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND onboarding_completed_at IS NOT NULL
  ) THEN
    RETURN;
  END IF;

  UPDATE public.profiles
  SET onboarding_completed_at = now(),
      updated_by = v_uid
  WHERE id = v_uid
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

COMMENT ON FUNCTION public.complete_onboarding() IS
  'Mark calling user onboarding as complete. Idempotent. No bypass needed (onboarding_completed_at is not a protected field).';


-- admin_update_user_profile: writes first_name, last_name, avatar_url,
-- updated_at. None protected. Preserve post-UPDATE null guard added in
-- 20260514040329 and audit-row logic.
CREATE OR REPLACE FUNCTION public.admin_update_user_profile(
  p_user_id      uuid,
  p_first_name   text DEFAULT NULL,
  p_last_name    text DEFAULT NULL,
  p_avatar_url   text DEFAULT NULL,
  p_clear_avatar boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'pg_temp', 'pg_catalog', 'public'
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
  -- a protected column on profiles. Removing the prior app.bypass_trigger
  -- closes the trigger-bypass scope finding.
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

  -- Silent-success guard (from 20260514040329): catch a future WHERE drift.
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
    PERFORM public.log_audit_event(
      p_user_id     => v_actor_id,
      p_action      => 'user.profile_updated',
      p_entity_type => 'user',
      p_entity_id   => p_user_id::text,
      p_before_data => v_before_data,
      p_after_data  => v_after_data
    );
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

COMMENT ON FUNCTION public.admin_update_user_profile(uuid, text, text, text, boolean) IS
  'Admin edits another user profile (name/avatar). is_admin() guard, post-UPDATE null check (2026-05-14), atomic audit row via log_audit_event with before/after of changed fields only. No trigger bypass: none of the mutated columns is protected.';

COMMIT;
