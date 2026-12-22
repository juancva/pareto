CREATE FUNCTION public.only_unlinks_deleted_users(p_old jsonb, p_new jsonb, p_columns text[])
 RETURNS boolean
 LANGUAGE sql
 VOLATILE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT p_old <> p_new
    AND p_old - p_columns = p_new - p_columns
    AND NOT EXISTS (
      SELECT 1
      FROM pg_catalog.unnest(p_columns) AS changed(name)
      WHERE p_new ->> changed.name IS DISTINCT FROM p_old ->> changed.name
        AND (
          p_new ->> changed.name IS NOT NULL
          OR EXISTS (SELECT 1 FROM auth.users WHERE id = (p_old ->> changed.name)::uuid)
        )
    )
$function$;

REVOKE ALL ON FUNCTION public.only_unlinks_deleted_users(jsonb, jsonb, text[])
  FROM PUBLIC, anon, authenticated, service_role;

-- replaces enforce_append_only from 20260612024828_resquash_hardening_logs_public.sql
CREATE OR REPLACE FUNCTION public.enforce_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF current_setting('app.purge_context', true) = 'true'
     AND TG_TABLE_NAME IN (
       'system_logs', 'integration_logs', 'analytics_events', 'email_logs', 'email_events'
     ) THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    ELSE
      RETURN NEW;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND public.only_unlinks_deleted_users(
       pg_catalog.to_jsonb(OLD), pg_catalog.to_jsonb(NEW), ARRAY['user_id', 'created_by']
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Table % is append-only; UPDATE and DELETE are not permitted', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$function$;

-- replaces protect_profile_fields from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_allowed text[] := COALESCE(
    pg_catalog.string_to_array(
      NULLIF(pg_catalog.current_setting('app.bypass_columns', true), ''),
      ','
    ),
    '{}'::text[]
  );
BEGIN
  IF pg_catalog.current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF public.only_unlinks_deleted_users(
       pg_catalog.to_jsonb(OLD), pg_catalog.to_jsonb(NEW),
       ARRAY['created_by', 'updated_by', 'deactivated_by', 'deleted_by']
     ) THEN
    RETURN NEW;
  END IF;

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
$function$;
