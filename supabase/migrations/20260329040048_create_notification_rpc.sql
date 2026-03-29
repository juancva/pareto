-- Migration: create_notification RPC (service_role only)
-- Replaces direct .from("notifications").insert() with a proper RPC.
-- Pattern: SECURITY DEFINER + REVOKE from authenticated (same as log_email).

CREATE OR REPLACE FUNCTION public.create_notification(
  p_user_id uuid,
  p_title text,
  p_body text DEFAULT NULL,
  p_type text DEFAULT 'info',
  p_metadata jsonb DEFAULT '{}',
  p_created_by uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, body, type, metadata, created_by, updated_by)
  VALUES (p_user_id, p_title, p_body, p_type, p_metadata, p_created_by, p_created_by);
END;
$$;

COMMENT ON FUNCTION public.create_notification(uuid, text, text, text, jsonb, uuid) IS
  'Creates a notification for a user. Service_role only (REVOKE from authenticated).';

REVOKE EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, jsonb, uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.create_notification(uuid, text, text, text, jsonb, uuid) FROM anon;

-- Add CHECK constraint on type column (defense in depth)
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('info', 'success', 'warning', 'error', 'system'));
