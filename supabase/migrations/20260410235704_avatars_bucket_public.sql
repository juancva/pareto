-- Make the avatars bucket public so getPublicUrl() works without signed URLs.
-- Avatars are profile photos — not sensitive data.
UPDATE storage.buckets SET public = true WHERE id = 'avatars';
