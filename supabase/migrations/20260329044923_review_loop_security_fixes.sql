-- Review loop iteration 1: security fixes
-- Addresses: log_event log poisoning + notifications missing UPDATE RLS policy

-- Revoke log_event from authenticated to prevent log poisoning.
-- lib/logging/index.ts already calls via service_role, so no app code change needed.
REVOKE EXECUTE ON FUNCTION public.log_event(text, text, text, jsonb) FROM authenticated;

-- Add UPDATE policy for notifications so mark_notification_read/mark_all_notifications_read
-- RPCs (SECURITY INVOKER) can update rows through RLS.
CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
