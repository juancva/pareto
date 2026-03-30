-- Composite index for cursor-based pagination on audit_logs.
-- Supports ORDER BY created_at DESC, id DESC used by get_admin_audit_logs RPC.
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at_id
  ON public.audit_logs (created_at DESC, id DESC);
