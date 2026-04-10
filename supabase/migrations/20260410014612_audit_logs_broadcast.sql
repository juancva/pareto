-- Migration: Audit Logs Realtime Broadcast
-- Purpose: Broadcasts a Realtime event on audit_logs INSERT so the admin
--          audit log table refreshes automatically with new entries.
-- Consumer: packages/hooks/src/use-realtime-admin-audit-logs.ts

-- Trigger function: sends broadcast to admin-scoped channel on INSERT
CREATE OR REPLACE FUNCTION public.broadcast_audit_log_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object(
      'event', 'audit_log_created',
      'id', NEW.id,
      'updated_at', NOW()
    ),
    'audit_log_created',
    'admin-audit-logs-updates',
    false
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.broadcast_audit_log_insert() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.broadcast_audit_log_insert() FROM anon, authenticated, service_role;

COMMENT ON FUNCTION public.broadcast_audit_log_insert() IS
  'Broadcasts Realtime event on audit_logs INSERT. Consumer: packages/hooks/src/use-realtime-admin-audit-logs.ts';

-- Trigger: fires AFTER INSERT only (audit logs are append-only)
CREATE TRIGGER broadcast_audit_log_insert
  AFTER INSERT ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.broadcast_audit_log_insert();
