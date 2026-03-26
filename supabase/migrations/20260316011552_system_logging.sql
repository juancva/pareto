-- ============================================================
-- System Logging — Structured server-side debug/error logs
-- Append-only table for debugging. No audit fields (machine-generated).
-- 90-day retention recommended (purge via scheduled job).
-- Risk: SAFE (additive — new table + function)
-- ============================================================

-- ============================================================
-- 1. system_logs table
-- ============================================================
CREATE TABLE public.system_logs (
  id         bigint       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  level      text         NOT NULL CHECK (level IN ('error', 'warn', 'info', 'debug')),
  source     text         NOT NULL,
  message    text         NOT NULL,
  context    jsonb        NOT NULL DEFAULT '{}',
  created_at timestamptz  NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.system_logs IS
  'Structured server-side logs for debugging. Append-only, no audit fields. Recommended: purge rows older than 90 days via scheduled job.';

COMMENT ON COLUMN public.system_logs.id IS
  'bigint (not uuid): append-only internal log, never exposed via API or referenced by FK. Sequential ID is more efficient for high-volume inserts and time-range scans.';

-- Indexes: filter by time range, filter by severity
CREATE INDEX idx_system_logs_created_at ON public.system_logs (created_at);
CREATE INDEX idx_system_logs_level      ON public.system_logs (level);

-- ============================================================
-- 2. RLS — admin-only read, no direct writes
-- ============================================================
ALTER TABLE public.system_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY system_logs_select_admin ON public.system_logs
  FOR SELECT
  USING ((SELECT public.is_admin()));

-- No INSERT/UPDATE/DELETE policies.
-- All inserts go through log_event() which is SECURITY DEFINER.

-- ============================================================
-- 3. log_event() — structured log insertion via RPC
-- ============================================================
CREATE OR REPLACE FUNCTION public.log_event(
  p_level   text,
  p_source  text,
  p_message text,
  p_context jsonb DEFAULT '{}'
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.system_logs (level, source, message, context)
  VALUES (p_level, p_source, p_message, p_context);
END;
$$;

COMMENT ON FUNCTION public.log_event(text, text, text, jsonb) IS
  'Inserts a structured log entry. SECURITY DEFINER bypasses RLS. Sources: edge-function, rpc, trigger, server-action.';

-- No anon grant: unauthenticated users must not write logs directly
GRANT EXECUTE ON FUNCTION public.log_event(text, text, text, jsonb) TO authenticated, service_role;

-- ============================================================
-- Rollback
-- ============================================================
-- DROP FUNCTION IF EXISTS public.log_event(text, text, text, jsonb);
-- DROP POLICY IF EXISTS system_logs_select_admin ON public.system_logs;
-- DROP TABLE IF EXISTS public.system_logs;
