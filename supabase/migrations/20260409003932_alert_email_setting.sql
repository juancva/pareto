-- Dynamic alert email via app_settings.
--
-- Motivation: pipeline and system alerts (background jobs, cost spikes,
-- integration failures) need a recipient that can be rotated without a
-- redeploy and without touching Edge Function env vars. Storing the
-- recipient in app_settings keeps one source of truth across local/dev/prod
-- and mirrors how AI budget thresholds are already managed.
--
-- Secrets (POSTMARK_API_KEY, POSTMARK_FROM_EMAIL) stay in env vars; only
-- the non-secret recipient moves to the DB.

-- 1. Seed the key. Default NULL; each env overrides via seed or manual UPDATE.
INSERT INTO public.app_settings (key, value, description, value_type, is_public)
VALUES (
  'alert_email',
  'null'::jsonb,
  'Internal recipient for pipeline/system alerts. NULL disables email alerts.',
  'string',
  false
)
ON CONFLICT (key) DO NOTHING;

-- 2. RPC used by Edge Functions. SECURITY DEFINER so service_role clients can
--    read it without hitting the app_settings RLS policy (admin-only SELECT).
--    Returns text (not json) for simple consumption in Deno.
CREATE OR REPLACE FUNCTION public.get_alert_email()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NULLIF(value #>> '{}', '')
  FROM public.app_settings
  WHERE key = 'alert_email'
    AND deleted_at IS NULL
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_alert_email() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_alert_email() TO service_role;

COMMENT ON FUNCTION public.get_alert_email() IS
  'Returns the current internal alert recipient from app_settings.alert_email. NULL = alerts disabled. service_role only.';
