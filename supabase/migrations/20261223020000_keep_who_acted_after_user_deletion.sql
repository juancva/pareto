ALTER TABLE public.audit_logs DROP CONSTRAINT audit_logs_user_id_fkey;

COMMENT ON COLUMN public.audit_logs.user_id IS 'Who acted. No foreign key on purpose: the id stays after that user is deleted.';

REVOKE ALL ON TABLE public.audit_logs FROM service_role;
GRANT SELECT, INSERT ON TABLE public.audit_logs TO service_role;

-- replaces enforce_append_only from 20261222205120_version_published_legal_pages.sql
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

  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME <> 'audit_logs' AND public.only_unlinks_deleted_users(
       pg_catalog.to_jsonb(OLD), pg_catalog.to_jsonb(NEW),
       ARRAY['user_id', 'created_by', 'published_by']
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Table % is append-only; UPDATE and DELETE are not permitted', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$function$;
