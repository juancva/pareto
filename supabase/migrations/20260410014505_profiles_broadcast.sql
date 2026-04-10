-- Migration: Profiles Realtime Broadcast
-- Purpose: Broadcasts a Realtime event on profiles UPDATE so connected clients
--          can invalidate their cached profile instantly.
-- Consumer: packages/hooks/src/use-realtime-profile.ts

-- Trigger function: sends broadcast to user-scoped channel on every UPDATE
CREATE OR REPLACE FUNCTION public.broadcast_profile_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object(
      'event', 'profile_updated',
      'id', NEW.id,
      'updated_at', NOW()
    ),
    'profile_updated',
    'user:' || NEW.id || ':profile',
    false
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.broadcast_profile_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.broadcast_profile_change() FROM anon, authenticated, service_role;

COMMENT ON FUNCTION public.broadcast_profile_change() IS
  'Broadcasts Realtime event on profiles UPDATE to user-scoped channel. Consumer: packages/hooks/src/use-realtime-profile.ts';

-- Trigger: fires AFTER UPDATE on each row
CREATE TRIGGER broadcast_profile_update
  AFTER UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.broadcast_profile_change();
