-- Revoke public access to is_last_active_admin helper.
-- SECURITY DEFINER RPCs can still call it (they run as function owner).
-- Prevents authenticated users from calling it directly.
REVOKE EXECUTE ON FUNCTION public.is_last_active_admin(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_last_active_admin(uuid) FROM anon;
