-- Migration: Legal Pages Realtime Broadcast
-- Purpose: Broadcasts a Realtime event on legal_pages changes so connected
--          clients can invalidate their cached legal pages instantly.
-- Consumer: packages/hooks/src/use-realtime-legal-pages.ts

-- Trigger function: sends broadcast to global channel
CREATE OR REPLACE FUNCTION public.broadcast_legal_pages_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object(
      'event', 'legal_page_changed',
      'updated_at', NOW()
    ),
    'legal_page_changed',
    'legal-pages-updates',
    false
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.broadcast_legal_pages_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.broadcast_legal_pages_change() FROM anon, authenticated, service_role;

COMMENT ON FUNCTION public.broadcast_legal_pages_change() IS
  'Broadcasts Realtime event on legal_pages changes. Consumer: packages/hooks/src/use-realtime-legal-pages.ts';

-- Trigger: fires on INSERT, UPDATE, or DELETE
CREATE TRIGGER broadcast_legal_pages_change
  AFTER INSERT OR UPDATE OR DELETE ON public.legal_pages
  FOR EACH ROW
  EXECUTE FUNCTION public.broadcast_legal_pages_change();
