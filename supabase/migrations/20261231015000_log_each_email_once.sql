CREATE INDEX idx_email_logs_provider_id ON public.email_logs (provider_id);

-- replaces log_email from 20260101000500_emails.sql
CREATE OR REPLACE FUNCTION public.log_email(
  p_to_email text,
  p_subject text,
  p_template text,
  p_provider_id text DEFAULT NULL,
  p_user_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('email_logs:' || p_provider_id, 0));

  INSERT INTO public.email_logs (to_email, subject, template, provider_id, user_id)
  SELECT p_to_email, p_subject, p_template, p_provider_id, p_user_id
  WHERE NOT EXISTS (
    SELECT 1 FROM public.email_logs AS sent WHERE sent.provider_id = p_provider_id
  );

  IF p_template = 'welcome' THEN
    UPDATE public.profiles SET welcomed_at = pg_catalog.now() WHERE id = p_user_id AND welcomed_at IS NULL;
  END IF;
END;
$$;
COMMENT ON FUNCTION public.log_email(text, text, text, text, uuid) IS 'The first welcome email of a user also sets profiles.welcomed_at. A provider id that is already logged adds no row, because the provider answers a repeated send with the id of the first.';
