-- Admin Settings Cleanup (ADR-0083)
--
-- This migration removes orphaned brand_settings storage and adds real,
-- end-to-end-wired notification flags backed by app_settings.
--
-- Out:
--   - organizations.brand_settings JSONB column (was orphaned: stored but
--     never applied globally; brand identity is fork-time per ADR-0083)
--   - get_my_brand_settings() RPC
--   - update_brand_settings(jsonb) RPC
--
-- In:
--   - 1 seeded row in app_settings:
--       email_welcome_enabled  (gates welcome email on signup)
--   - get_notification_flags() RPC: admin-only, returns all gating flags
--   - update_notification_flag(p_key, p_value) RPC: admin-only, key whitelist
--   - get_notification_flag(p_key) RPC: service_role only, used by send-email
--     edge function to gate sends
--
-- Why only 1 flag (not 5 like the old placeholder UI):
--   The previous UI shipped 5 disabled toggles with no backend. We ship only
--   the flags that gate REAL email emit code where admin-skip is safe. Welcome
--   email is a marketing/onboarding nicety so it is gateable. Security-alert
--   templates (password-reset, email-change) are mandatory account-recovery
--   flows: gating them would let an admin lock users out, so they emit
--   unconditionally. Forks add more flags via upsert_app_setting() when they
--   wire the corresponding emission code.
--
-- Realtime: app_settings already has broadcast_app_settings_change trigger
-- (baseline migration line 3472). The admin UI subscribes to that channel
-- via use-notification-flags hook, so two admin sessions stay in sync.

-- ─── Drop brand_settings column + RPCs ────────────────────────────────────────
--
-- DESTRUCTIVE: ALTER TABLE ... DROP COLUMN is irreversible. This is intentional
-- for the Pareto baseline (the column was never wired into anything user-facing
-- per ADR-0083). If your fork shipped Wave 3 with brand_settings populated AND
-- depends on those values, copy them to a new column BEFORE applying this
-- migration. There is no in-template backup step because the baseline never
-- stored real data here.

DROP FUNCTION IF EXISTS public.update_brand_settings(jsonb);
DROP FUNCTION IF EXISTS public.get_my_brand_settings();

ALTER TABLE public.organizations DROP COLUMN IF EXISTS brand_settings;

-- ─── Seed notification flags ──────────────────────────────────────────────────

INSERT INTO public.app_settings (key, value, description, value_type, is_public)
VALUES
  (
    'email_welcome_enabled',
    'true'::jsonb,
    'Send a welcome email to new users after sign-up. Gates the welcome template in send-email edge function.',
    'boolean',
    false
  )
ON CONFLICT (key) DO NOTHING;

-- ─── RPC: get_notification_flags (admin) ──────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_notification_flags()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_object_agg(key, value)
    INTO v_result
    FROM public.app_settings
   WHERE deleted_at IS NULL
     AND key LIKE 'email\_%' ESCAPE '\';

  RETURN COALESCE(v_result, '{}'::jsonb);
END;
$$;

ALTER FUNCTION public.get_notification_flags() OWNER TO postgres;

COMMENT ON FUNCTION public.get_notification_flags() IS
  'Returns all email gating flags as {key: value}. Admin only. Consumer: lib/hooks/use-notification-flags.ts';

REVOKE EXECUTE ON FUNCTION public.get_notification_flags() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_notification_flags() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_notification_flags() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_notification_flags() TO service_role;

-- ─── RPC: update_notification_flag (admin) ────────────────────────────────────

CREATE OR REPLACE FUNCTION public.update_notification_flag(
  p_key text,
  p_value boolean
)
RETURNS public.app_settings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_result public.app_settings;
  v_allowed_keys text[] := ARRAY[
    'email_welcome_enabled'
  ];
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  IF NOT (p_key = ANY (v_allowed_keys)) THEN
    RAISE EXCEPTION 'Unknown notification flag: %', p_key
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.app_settings
     SET value      = to_jsonb(p_value),
         updated_at = now(),
         updated_by = (SELECT auth.uid())
   WHERE key = p_key
     AND deleted_at IS NULL
   RETURNING * INTO v_result;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Notification flag % not found. Run baseline seed.', p_key
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;

ALTER FUNCTION public.update_notification_flag(text, boolean) OWNER TO postgres;

COMMENT ON FUNCTION public.update_notification_flag(text, boolean) IS
  'Update a notification flag (boolean). Admin only. Key whitelist enforced server-side.';

REVOKE EXECUTE ON FUNCTION public.update_notification_flag(text, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.update_notification_flag(text, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.update_notification_flag(text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_notification_flag(text, boolean) TO service_role;

-- ─── RPC: get_notification_flag (service_role for edge function) ──────────────

CREATE OR REPLACE FUNCTION public.get_notification_flag(p_key text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_value jsonb;
BEGIN
  -- No is_admin() check: this RPC is service_role only via GRANTs below.
  -- Returns true (fail-open) if flag does not exist, so a missing seed never
  -- silently disables emails. Logged via the edge function's email_logs.

  SELECT value
    INTO v_value
    FROM public.app_settings
   WHERE key = p_key
     AND deleted_at IS NULL;

  IF v_value IS NULL THEN
    RETURN true;
  END IF;

  IF jsonb_typeof(v_value) <> 'boolean' THEN
    RAISE WARNING 'Notification flag % is not boolean (got %); defaulting to true',
      p_key, jsonb_typeof(v_value);
    RETURN true;
  END IF;

  -- jsonb -> boolean direct via #>> '{}' (Postgres has no jsonb::boolean cast).
  RETURN (v_value #>> '{}')::boolean;
END;
$$;

ALTER FUNCTION public.get_notification_flag(text) OWNER TO postgres;

COMMENT ON FUNCTION public.get_notification_flag(text) IS
  'Returns boolean flag for a single notification key. Fail-open: returns true on missing key OR non-boolean value (logged via RAISE WARNING). service_role only (called by send-email edge function).';

REVOKE EXECUTE ON FUNCTION public.get_notification_flag(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_notification_flag(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_notification_flag(text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.get_notification_flag(text) TO service_role;

-- ─── Index: support LIKE pattern in get_notification_flags ────────────────────
-- get_notification_flags() filters by `key LIKE 'email\_%'`. With the default
-- B-tree opclass this stays a seq scan; text_pattern_ops makes it index-able
-- and survives forks that grow app_settings beyond a handful of rows.

CREATE INDEX IF NOT EXISTS idx_app_settings_key_pattern
  ON public.app_settings (key text_pattern_ops)
  WHERE deleted_at IS NULL;
