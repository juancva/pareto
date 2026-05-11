-- ============================================================================
-- Make avatars storage bucket public
-- ============================================================================
--
-- Avatars are intentionally shareable: any user with the URL can view.
-- A public bucket eliminates the signed-URL roundtrip in every consumer
-- (admin users table, account profile page, edit-user dialog) and matches
-- the convention used by most SaaS apps for profile pictures.
--
-- RLS on storage.objects still controls who can WRITE (user can write to
-- {auth.uid()}/* OR is_admin()). Only READ becomes unauthenticated.
-- ============================================================================

UPDATE storage.buckets
SET public = true
WHERE id = 'avatars';
