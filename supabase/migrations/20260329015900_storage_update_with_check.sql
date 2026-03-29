-- Add explicit WITH CHECK to UPDATE policies for INSERT/UPDATE parity.
-- PostgreSQL uses USING as WITH CHECK when omitted, but explicit is safer.

DROP POLICY IF EXISTS "User can update own avatar" ON storage.objects;
CREATE POLICY "User can update own avatar"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Admins can update app assets" ON storage.objects;
CREATE POLICY "Admins can update app assets"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'app-assets'
  AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND app_role = 'admin')
)
WITH CHECK (
  bucket_id = 'app-assets'
  AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND app_role = 'admin')
);

-- Strip query params from avatar_url paths left by cache-busters (e.g., "uuid/avatar.webp?t=123")
UPDATE public.profiles
SET avatar_url = regexp_replace(avatar_url, '\?.*$', '')
WHERE avatar_url IS NOT NULL
  AND avatar_url LIKE '%?%'
  AND avatar_url NOT LIKE 'http%';
