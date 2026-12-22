-- Closes the permission, settings and retention gaps found in the 2026-12-21 audit.
-- CREATE OR REPLACE keeps the current grants.
--
-- 1. update_member_role: an org admin could demote an owner while another owner existed.
-- 2. update_my_organization_name: any active member could rename the organization.
-- 3. Role RPCs are the only audit writer for role changes, under the action the audit
--    log filter knows (user.role_changed). Older rows keep their original action.
-- 4. Every SECURITY DEFINER function runs with an empty search_path (ADR-0101).
-- 5. Grants match each function's own caller check.
-- 6. app_settings rows the code requires exist without the development seed.
-- 7. Retention purge is scheduled again (ADR-0122); the squash dropped the cron jobs.

-- ===== 1, 3, 4. Role RPCs =====

CREATE OR REPLACE FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    AND deleted_at IS NULL
    AND deactivated_at IS NULL;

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

  -- Owner-only in both directions: an org admin can neither promote to nor demote an owner.
  IF v_target_current_role = 'owner' AND p_new_role <> 'owner' THEN
    IF v_caller_org_role <> 'owner' THEN
      RAISE EXCEPTION 'Only owners can demote an owner' USING ERRCODE = '42501';
    END IF;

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
    v_caller_id,
    'user.role_changed',
    'user',
    p_user_id::text,
    jsonb_build_object('org_role', v_target_current_role, 'org_id', p_org_id),
    jsonb_build_object('org_role', p_new_role)
  );

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    v_caller_id,
    'user.role_changed',
    'user',
    p_user_id::text,
    jsonb_build_object('app_role', v_target_current_role),
    jsonb_build_object('app_role', p_new_role)
  );

  RETURN json_build_object('id', p_user_id, 'app_role', p_new_role);
END;
$function$;

-- ===== 2. Organization name =====

CREATE OR REPLACE FUNCTION public.update_my_organization_name(p_name text) RETURNS json
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_uid       uuid;
  v_is_active boolean;
  v_org_id    uuid;
  v_org_role  text;
  v_result    json;
BEGIN
  -- Explicit auth check (SECURITY DEFINER bypasses RLS)
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  -- Check active status
  SELECT is_active, organization_id, org_role
    INTO v_is_active, v_org_id, v_org_role
  FROM public.profiles
  WHERE id = v_uid AND deleted_at IS NULL;

  IF NOT COALESCE(v_is_active, false) THEN
    RAISE EXCEPTION 'Account is deactivated'
      USING ERRCODE = '28000';
  END IF;

  IF v_org_role IS NULL OR v_org_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Org admin access required' USING ERRCODE = '42501';
  END IF;

  -- Validate name
  p_name := NULLIF(TRIM(p_name), '');
  IF p_name IS NULL OR length(p_name) < 2 OR length(p_name) > 100 THEN
    RAISE EXCEPTION 'Organization name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.organizations
  SET name = p_name,
      is_name_custom = true,
      updated_at = now(),
      updated_by = v_uid
  WHERE id = v_org_id
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',             id,
    'name',           name,
    'slug',           slug,
    'is_name_custom', is_name_custom
  ) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Organization not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;

-- ===== 4. Purge functions (bodies are already schema-qualified) =====

ALTER FUNCTION public.purge_system_logs()      SET search_path = '';
ALTER FUNCTION public.purge_integration_logs() SET search_path = '';
ALTER FUNCTION public.purge_analytics_events() SET search_path = '';
ALTER FUNCTION public.purge_email_logs()       SET search_path = '';
ALTER FUNCTION public.purge_email_events()     SET search_path = '';

-- ===== 5. Grants =====

REVOKE EXECUTE ON FUNCTION public.log_storage_integration(text, boolean, integer, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.bulk_insert_notifications(jsonb) FROM PUBLIC, anon, authenticated;

-- ===== 6. Required settings =====

INSERT INTO public.app_settings (key, value, description, value_type, is_public)
VALUES
  ('app_name', '"Pareto"'::jsonb, 'Application display name', 'string', true),
  ('postal_address', '""'::jsonb, 'Physical mailing address for email footers (CAN-SPAM compliance). Empty = omit footer address.', 'string', true),
  ('auth_magic_link_enabled', 'true'::jsonb, 'Whether the login page offers magic-link (passwordless) sign-in.', 'boolean', true),
  ('email_welcome_enabled', 'true'::jsonb, 'Whether new users receive the welcome email.', 'boolean', false)
ON CONFLICT (key) DO NOTHING;

-- ===== 7. Retention schedule (UTC, staggered) =====

DO $$
DECLARE
  jobs text[][] := ARRAY[
    ARRAY['purge-system-logs',      '0 3 * * *',  'SELECT public.purge_system_logs()'],
    ARRAY['purge-integration-logs', '10 3 * * *', 'SELECT public.purge_integration_logs()'],
    ARRAY['purge-analytics-events', '20 3 * * *', 'SELECT public.purge_analytics_events()'],
    ARRAY['purge-email-logs',       '30 3 * * *', 'SELECT public.purge_email_logs()'],
    ARRAY['purge-email-events',     '40 3 * * *', 'SELECT public.purge_email_events()']
  ];
  j text[];
BEGIN
  IF to_regnamespace('cron') IS NULL THEN
    RAISE NOTICE 'pg_cron is not installed: retention purge is NOT scheduled.';
    RETURN;
  END IF;

  -- cron.schedule with an existing job name replaces that job.
  FOREACH j SLICE 1 IN ARRAY jobs LOOP
    PERFORM cron.schedule(j[1], j[2], j[3]);
  END LOOP;
END $$;
