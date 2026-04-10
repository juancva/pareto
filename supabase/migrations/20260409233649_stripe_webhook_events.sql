-- Stripe webhook idempotency table + RPC
-- Used by supabase/functions/_examples/stripe-webhook to prevent double-processing
-- on Stripe retries. Called from Edge Functions via service_role client.
--
-- Blueprint backend layer hierarchy (RPC > Edge Function > Route Handler > Server Action)
-- places this idempotency check at the RPC layer because it is SQL-pure:
-- a single INSERT with ON CONFLICT DO NOTHING returning a boolean.
-- Standard: agent-os/standards/global/backend-layer-selection.md

-- ============================================================
-- Table: stripe_webhook_events
-- ============================================================
CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_event_id  text NOT NULL UNIQUE,
  event_type       text NOT NULL,
  processed_at     timestamptz NOT NULL DEFAULT now(),
  created_at       timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.stripe_webhook_events IS
  'Idempotency ledger for Stripe webhooks. One row per unique stripe_event_id.';

CREATE INDEX IF NOT EXISTS idx_stripe_webhook_events_event_type
  ON public.stripe_webhook_events (event_type, processed_at DESC);

-- ============================================================
-- RLS: service_role only (no authenticated/anon access)
-- ============================================================
ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stripe_webhook_events FORCE ROW LEVEL SECURITY;

-- No policies for authenticated/anon: the default deny stands.
-- service_role bypasses RLS, so Edge Functions can read/write via RPC below.

-- ============================================================
-- RPC: check_and_record_webhook_event
-- Atomic "claim" of a Stripe event. Returns true if newly recorded
-- (caller should process), false if already processed (caller should skip).
-- ============================================================
CREATE OR REPLACE FUNCTION public.check_and_record_webhook_event(
  p_stripe_event_id text,
  p_event_type      text
)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_inserted boolean;
BEGIN
  -- Defense-in-depth: only service_role (Edge Functions) or direct DB may call
  IF current_setting('role', true) IS NOT NULL
     AND current_setting('role', true) NOT IN ('service_role', 'supabase_admin', 'postgres', 'none') THEN
    RAISE EXCEPTION 'service_role required'
      USING ERRCODE = '42501';
  END IF;

  IF p_stripe_event_id IS NULL OR TRIM(p_stripe_event_id) = '' THEN
    RAISE EXCEPTION 'stripe_event_id is required'
      USING ERRCODE = '22023';
  END IF;

  IF p_event_type IS NULL OR TRIM(p_event_type) = '' THEN
    RAISE EXCEPTION 'event_type is required'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.stripe_webhook_events (stripe_event_id, event_type)
  VALUES (p_stripe_event_id, p_event_type)
  ON CONFLICT (stripe_event_id) DO NOTHING
  RETURNING true INTO v_inserted;

  RETURN COALESCE(v_inserted, false);
END;
$$;

REVOKE ALL ON FUNCTION public.check_and_record_webhook_event(text, text) FROM public;
REVOKE ALL ON FUNCTION public.check_and_record_webhook_event(text, text) FROM authenticated;
REVOKE ALL ON FUNCTION public.check_and_record_webhook_event(text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.check_and_record_webhook_event(text, text) TO service_role;

COMMENT ON FUNCTION public.check_and_record_webhook_event(text, text) IS
  'Atomic idempotency claim for Stripe webhook events. Returns true if this call inserted the row (process the event), false if the event was already recorded (skip). service_role only.';
