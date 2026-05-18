-- ============================================================================
-- Iter-8 P3 defense-in-depth hardening (security re-audit follow-up)
-- ============================================================================
--
-- Source: security-findings.md iter-8 section, items
--   - rls:storage_objects:avatars_policies_missing_to_authenticated
--   - rpc:log_audit_event:no_internal_role_gate (+ log_email, log_integration_event)
--
-- Neither item is exploitable today. Both are template-quality hardening so
-- that a future drift (new bucket added without the role clause, or a GRANT
-- slip that exposes a log RPC to authenticated) fails closed instead of open.
--
-- See ADR-0072 (defense-in-depth role gating) and the sibling files_* policy
-- shape in 20260505135208_squashed_baseline.sql for prior art.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. Avatar storage policies: add TO authenticated for symmetry with files_*
-- ----------------------------------------------------------------------------
-- Current policies (issued in 20260510214510_admin_update_user_profile_and_avatar_storage_rls.sql)
-- default to PUBLIC. The predicates fail closed for anon (auth.uid() returns null,
-- public.is_admin() returns false), so this is not exploitable. The TO clause is
-- defense-in-depth: it short-circuits policy evaluation for anon entirely and
-- matches the shape every other storage.objects policy uses (files_select,
-- files_insert, files_update, files_delete).

DROP POLICY IF EXISTS "User or admin can upload avatar" ON "storage"."objects";

CREATE POLICY "User or admin can upload avatar" ON "storage"."objects"
  FOR INSERT
  TO authenticated
  WITH CHECK (
    "bucket_id" = 'avatars'
    AND (
      ("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() ))::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "User or admin can update avatar" ON "storage"."objects";

CREATE POLICY "User or admin can update avatar" ON "storage"."objects"
  FOR UPDATE
  TO authenticated
  USING (
    "bucket_id" = 'avatars'
    AND (
      ("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() ))::text
      OR public.is_admin()
    )
  )
  WITH CHECK (
    "bucket_id" = 'avatars'
    AND (
      ("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() ))::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "User or admin can delete avatar" ON "storage"."objects";

CREATE POLICY "User or admin can delete avatar" ON "storage"."objects"
  FOR DELETE
  TO authenticated
  USING (
    "bucket_id" = 'avatars'
    AND (
      ("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() ))::text
      OR public.is_admin()
    )
  );


-- ----------------------------------------------------------------------------
-- 2. Log RPCs: add internal role gate (mirrors log_event)
-- ----------------------------------------------------------------------------
-- log_event already carries the gate (squashed_baseline.sql:1774-1781). The
-- other 3 audit/email/integration log RPCs are SECURITY DEFINER and could
-- become writable from authenticated if a GRANT EXECUTE slipped in (the
-- protect_profile_fields regression class). The gate makes such a slip
-- fail closed: only service_role, supabase_admin, postgres, or direct DB
-- connections (role = 'none') can insert into the log tables.
--
-- log_analytics_event is intentionally out of scope: same class of risk,
-- lower stakes (analytics poisoning vs audit poisoning), flagged for a
-- future hardening pass.

CREATE OR REPLACE FUNCTION public.log_audit_event(
  p_user_id uuid,
  p_action text,
  p_entity_type text DEFAULT NULL,
  p_entity_id text DEFAULT NULL,
  p_before_data jsonb DEFAULT NULL,
  p_after_data jsonb DEFAULT NULL,
  p_ip_address text DEFAULT NULL
) RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = 'pg_temp', 'pg_catalog', 'public'
AS $$
BEGIN
  -- Defense-in-depth: only service_role or direct DB connections can call this.
  -- current_setting('role', true) returns 'none' for direct psql (seeds, migrations).
  IF current_setting('role', true) IS NOT NULL
     AND current_setting('role', true) NOT IN ('service_role', 'supabase_admin', 'postgres', 'none') THEN
    RAISE EXCEPTION 'service_role required'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data, ip_address)
  VALUES (p_user_id, p_action, p_entity_type, p_entity_id, p_before_data, p_after_data, p_ip_address);
END;
$$;


CREATE OR REPLACE FUNCTION public.log_email(
  p_to_email text,
  p_subject text,
  p_template text,
  p_provider_id text DEFAULT NULL,
  p_status text DEFAULT 'sent',
  p_error_message text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
) RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = 'pg_temp', 'pg_catalog', 'public'
AS $$
BEGIN
  IF current_setting('role', true) IS NOT NULL
     AND current_setting('role', true) NOT IN ('service_role', 'supabase_admin', 'postgres', 'none') THEN
    RAISE EXCEPTION 'service_role required'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.email_logs (to_email, subject, template, provider_id, status, error_message, metadata)
  VALUES (p_to_email, p_subject, p_template, p_provider_id, p_status, p_error_message, p_metadata);
END;
$$;


CREATE OR REPLACE FUNCTION public.log_integration_event(
  p_service text,
  p_direction text,
  p_status_code integer DEFAULT NULL,
  p_request_summary text DEFAULT NULL,
  p_response_summary text DEFAULT NULL,
  p_duration_ms integer DEFAULT NULL
) RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = 'pg_temp', 'pg_catalog', 'public'
AS $$
BEGIN
  IF current_setting('role', true) IS NOT NULL
     AND current_setting('role', true) NOT IN ('service_role', 'supabase_admin', 'postgres', 'none') THEN
    RAISE EXCEPTION 'service_role required'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.integration_logs (service, direction, status_code, request_summary, response_summary, duration_ms)
  VALUES (p_service, p_direction, p_status_code, p_request_summary, p_response_summary, p_duration_ms);
END;
$$;
