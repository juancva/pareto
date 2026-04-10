-- Migration: Admin Users Realtime Broadcast
-- Purpose: Broadcasts a Realtime event on profiles changes relevant to admin
--          user management (role changes, activation status) so the admin users
--          table refreshes automatically.
-- Consumer: apps/web/lib/hooks/use-realtime-admin-users.ts

-- Trigger function: sends broadcast to admin-scoped channel
CREATE OR REPLACE FUNCTION public.broadcast_admin_users_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object(
      'event', 'user_updated',
      'updated_at', NOW()
    ),
    'user_updated',
    'admin-users-updates',
    false
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.broadcast_admin_users_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.broadcast_admin_users_change() FROM anon, authenticated, service_role;

COMMENT ON FUNCTION public.broadcast_admin_users_change() IS
  'Broadcasts Realtime event on admin-relevant profiles changes. Consumer: apps/web/lib/hooks/use-realtime-admin-users.ts';

-- Trigger: fires on INSERT, role/status changes, or DELETE
CREATE TRIGGER broadcast_admin_users_change
  AFTER INSERT OR UPDATE OF app_role, is_active, deactivated_at OR DELETE
  ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.broadcast_admin_users_change();
