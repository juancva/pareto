-- email_logs: append-only table for tracking email delivery status.
-- Writes via log_email RPC (SECURITY DEFINER, service_role only).
-- SELECT: admin only.

CREATE TABLE public.email_logs (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  to_email      text NOT NULL,
  subject       text NOT NULL,
  template      text NOT NULL,
  provider_id   text,
  status        text NOT NULL DEFAULT 'sent'
                CHECK (status IN ('sent', 'delivered', 'opened', 'bounced', 'failed', 'complained')),
  error_message text,
  metadata      jsonb DEFAULT '{}'::jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  delivered_at  timestamptz,
  opened_at     timestamptz
);

COMMENT ON TABLE public.email_logs IS 'Append-only log of all emails sent through the application.';

-- RLS: force on, no INSERT/UPDATE/DELETE policies (writes via service_role RPC only)
ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_logs FORCE ROW LEVEL SECURITY;

-- Admin SELECT only
CREATE POLICY email_logs_select_admin ON public.email_logs
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()));

-- Index for webhook lookups by provider_id
CREATE INDEX idx_email_logs_provider_id ON public.email_logs (provider_id) WHERE provider_id IS NOT NULL;

-- Index for admin queries by template and status
CREATE INDEX idx_email_logs_template_status ON public.email_logs (template, status);

-- log_email RPC: SECURITY DEFINER, only callable via service_role
CREATE OR REPLACE FUNCTION public.log_email(
  p_to_email      text,
  p_subject       text,
  p_template      text,
  p_provider_id   text DEFAULT NULL,
  p_status        text DEFAULT 'sent',
  p_error_message text DEFAULT NULL,
  p_metadata      jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.email_logs (to_email, subject, template, provider_id, status, error_message, metadata)
  VALUES (p_to_email, p_subject, p_template, p_provider_id, p_status, p_error_message, p_metadata);
END;
$$;

-- Revoke from authenticated; service_role bypasses REVOKE by design
REVOKE EXECUTE ON FUNCTION public.log_email(text, text, text, text, text, text, jsonb) FROM authenticated;
