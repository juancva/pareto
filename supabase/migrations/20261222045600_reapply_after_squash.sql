REVOKE EXECUTE ON FUNCTION public.log_storage_integration(text, boolean, integer, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.bulk_insert_notifications(jsonb) FROM PUBLIC, anon, authenticated;

INSERT INTO public.app_settings (key, value, description, value_type, is_public)
VALUES
  ('app_name', '"Pareto"'::jsonb, 'Application display name', 'string', true),
  ('postal_address', '""'::jsonb, 'Physical mailing address for email footers (CAN-SPAM compliance). Empty = omit footer address.', 'string', true),
  ('auth_magic_link_enabled', 'true'::jsonb, 'Whether the login page offers magic-link (passwordless) sign-in.', 'boolean', true),
  ('email_welcome_enabled', 'true'::jsonb, 'Whether new users receive the welcome email.', 'boolean', false)
ON CONFLICT (key) DO NOTHING;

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

  FOREACH j SLICE 1 IN ARRAY jobs LOOP
    PERFORM cron.schedule(j[1], j[2], j[3]);
  END LOOP;
END $$;
