SELECT cron.unschedule(jobname) FROM cron.job WHERE jobname IN ('purge-integration-logs', 'purge-analytics-events');

DROP FUNCTION public.purge_integration_logs();
DROP FUNCTION public.purge_analytics_events();
DROP FUNCTION public.log_storage_integration(text, boolean, integer, integer);
DROP FUNCTION public.log_integration_event(text, text, integer, text, text, integer);
DROP FUNCTION public.log_analytics_event(uuid, text, jsonb, text);

DROP TRIGGER append_only_integration_logs ON public.integration_logs;
DROP TRIGGER append_only_analytics_events ON public.analytics_events;
DROP POLICY integration_logs_select_admin ON public.integration_logs;
DROP POLICY analytics_events_select_admin ON public.analytics_events;
REVOKE ALL ON TABLE public.integration_logs, public.analytics_events FROM PUBLIC, anon, authenticated;

-- replaces enforce_append_only from 20261223020000_keep_who_acted_after_user_deletion.sql
CREATE OR REPLACE FUNCTION public.enforce_append_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF current_setting('app.purge_context', true) = 'true'
     AND TG_TABLE_NAME IN ('system_logs', 'email_logs', 'email_events') THEN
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

DROP EXTENSION index_advisor;
DROP EXTENSION hypopg;
