DO $$
BEGIN
  PERFORM pg_catalog.set_config('app.purge_context', 'true', true);

  UPDATE public.email_events
  SET payload = '{}'::jsonb
  WHERE payload <> '{}'::jsonb;

  PERFORM pg_catalog.set_config('app.purge_context', '', true);
END $$;

COMMENT ON COLUMN public.email_events.payload IS 'Always empty. The event of the provider can carry links and personal data, and the product uses only the email id, the type and the time, which have their own columns.';
