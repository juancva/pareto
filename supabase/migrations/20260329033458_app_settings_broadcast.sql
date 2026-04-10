-- Migration: App Settings Realtime Broadcast
-- Purpose: Broadcasts a Realtime event on app_settings UPDATE so connected clients
--          can invalidate their cached settings instantly.
-- Consumer: lib/hooks/use-realtime-app-settings.ts

-- Trigger function: sends broadcast via realtime.send() on every UPDATE
CREATE OR REPLACE FUNCTION public.broadcast_app_settings_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object(
      'event', 'settings_changed',
      'key', NEW.key,
      'updated_at', NEW.updated_at
    ),
    'settings_changed',
    'app-settings-updates',
    false
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.broadcast_app_settings_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.broadcast_app_settings_change() FROM anon, authenticated, service_role;

COMMENT ON FUNCTION public.broadcast_app_settings_change() IS
  'Broadcasts Realtime event on app_settings UPDATE. Consumer: lib/hooks/use-realtime-app-settings.ts';

-- Trigger: fires AFTER UPDATE on each row
CREATE TRIGGER broadcast_app_settings_update
  AFTER UPDATE ON public.app_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.broadcast_app_settings_change();
