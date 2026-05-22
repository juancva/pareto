-- Slice 1 Auth Hardening: C04 + C05 + C06
--
-- C04: Add explicit INSERT policy on profiles (defense-in-depth).
--   auto_create_profile() is SECURITY DEFINER and bypasses RLS.
--   This policy explicitly blocks direct INSERT from application code.
--   The protect_profile_fields trigger handles UPDATE column invariants
--   (app_role, org_role, organization_id) so profiles_update WITH CHECK
--   only needs the owner-identity guard (id = auth.uid()).
--
-- C05: Wrap auto_create_profile() in EXCEPTION block so sign-up failures
--   surface a structured error instead of a raw Postgres exception.
--
-- C06: Swap inline NULL-bypass-vulnerable role check in log_audit_event,
--   log_email, log_integration_event for the canonical assert_internal_role
--   call (matches log_event and log_analytics_event, the reference pattern).
--   The inline check `IS NOT NULL AND NOT IN (...)` passes when role IS NULL,
--   silently allowing anonymous callers. assert_internal_role rejects NULL.


-- ============================================================
-- C04: profiles INSERT policy
-- ============================================================

CREATE POLICY "profiles_insert" ON public.profiles
  FOR INSERT
  WITH CHECK (false);

COMMENT ON POLICY "profiles_insert" ON public.profiles IS
  'Explicit block: profiles are created only by auto_create_profile() '
  '(SECURITY DEFINER, bypasses RLS). Direct INSERT from application code '
  'is never allowed. Intent must be explicit here so future devs cannot '
  'accidentally add permissive INSERT access.';


-- ============================================================
-- C05: auto_create_profile() with EXCEPTION block
-- ============================================================

CREATE OR REPLACE FUNCTION public.auto_create_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_org_id       uuid;
  v_display_name text;
BEGIN
  -- Sanitize: trim, cap at 85 chars so name + "'s organization" (15) fits in 100
  v_display_name := LEFT(TRIM(COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    split_part(NEW.email, '@', 1)
  )), 85);

  -- 1. Create personal organization
  INSERT INTO public.organizations (name, slug, is_name_custom, created_by, updated_by)
  VALUES (
    v_display_name || '''s organization',
    'org-' || gen_random_uuid()::text,
    false,
    NEW.id,
    NEW.id
  )
  RETURNING id INTO v_org_id;

  -- 2. Create profile linked to the new org (org_role = 'owner' directly)
  INSERT INTO public.profiles (id, email, first_name, last_name, organization_id, app_role, org_role, created_by, updated_by)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'last_name'), ''),
    v_org_id,
    'standard',
    'owner',
    NEW.id,
    NEW.id
  );

  RETURN NEW;

EXCEPTION WHEN OTHERS THEN
  -- Best-effort log: runs in the same transaction as the failed INSERT,
  -- so if the DB is in a bad state this entry also rolls back. That is
  -- acceptable: the RAISE below aborts auth.users creation too (transactional
  -- consistency preserved). The structured context helps trace failures in
  -- the Supabase Dashboard logs before the rollback.
  PERFORM public.log_event(
    'error',
    'trigger/auto_create_profile',
    'Failed to create org or profile for user ' || NEW.id::text,
    jsonb_build_object(
      'user_id',   NEW.id,
      'email',     NEW.email,
      'sqlerrm',   SQLERRM,
      'sqlstate',  SQLSTATE
    )
  );
  RAISE;
END;
$$;

COMMENT ON FUNCTION public.auto_create_profile() IS
  'Auto-creates organization and profile with owner role when a new '
  'auth.users row is inserted. EXCEPTION block logs + re-raises on failure '
  'to ensure auth user creation also aborts (no ghost users without profiles).';


-- ============================================================
-- C06: Replace inline NULL-bypass check with assert_internal_role
-- ============================================================

-- log_audit_event
CREATE OR REPLACE FUNCTION public.log_audit_event(
  p_user_id     uuid,
  p_action      text,
  p_entity_type text  DEFAULT NULL,
  p_entity_id   text  DEFAULT NULL,
  p_before_data jsonb DEFAULT NULL,
  p_after_data  jsonb DEFAULT NULL,
  p_ip_address  text  DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $$
BEGIN
  -- Canonical role gate: accepts service_role, supabase_admin, postgres, and
  -- 'none' (direct psql in seeds/migrations). Rejects NULL (anonymous callers).
  -- Replaces inline check that had a NULL bypass (IS NOT NULL AND NOT IN ...).
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data, ip_address)
  VALUES (p_user_id, p_action, p_entity_type, p_entity_id, p_before_data, p_after_data, p_ip_address);
END;
$$;

COMMENT ON FUNCTION public.log_audit_event(uuid, text, text, text, jsonb, jsonb, text) IS
  'Inserts an audit log entry. SECURITY DEFINER bypasses RLS. '
  'Role gate via public.assert_internal_role(p_allow_direct => true): '
  'rejects NULL/anonymous callers; allows seed/migration contexts.';


-- log_email
CREATE OR REPLACE FUNCTION public.log_email(
  p_to_email      text,
  p_subject       text,
  p_template      text,
  p_provider_id   text  DEFAULT NULL,
  p_status        text  DEFAULT 'sent',
  p_error_message text  DEFAULT NULL,
  p_metadata      jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.email_logs (to_email, subject, template, provider_id, status, error_message, metadata)
  VALUES (p_to_email, p_subject, p_template, p_provider_id, p_status, p_error_message, p_metadata);
END;
$$;

COMMENT ON FUNCTION public.log_email(text, text, text, text, text, text, jsonb) IS
  'Inserts an email log entry. SECURITY DEFINER bypasses RLS. '
  'Role gate via public.assert_internal_role(p_allow_direct => true).';


-- log_integration_event
CREATE OR REPLACE FUNCTION public.log_integration_event(
  p_service          text,
  p_direction        text,
  p_status_code      integer DEFAULT NULL,
  p_request_summary  text    DEFAULT NULL,
  p_response_summary text    DEFAULT NULL,
  p_duration_ms      integer DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.integration_logs (service, direction, status_code, request_summary, response_summary, duration_ms)
  VALUES (p_service, p_direction, p_status_code, p_request_summary, p_response_summary, p_duration_ms);
END;
$$;

COMMENT ON FUNCTION public.log_integration_event(text, text, integer, text, text, integer) IS
  'Inserts an integration log entry. SECURITY DEFINER bypasses RLS. '
  'Role gate via public.assert_internal_role(p_allow_direct => true).';
