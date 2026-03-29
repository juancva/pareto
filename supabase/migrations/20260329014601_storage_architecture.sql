-- Migration: Storage Architecture
-- Purpose: Make avatars private (signed URLs), use storage.foldername(),
--          create app-assets bucket (public, admin-write), migrate avatar_url paths.

-- =============================================================================
-- 1a. Make avatars bucket private
-- =============================================================================
-- Safe boilerplate default: private avatars use signed URLs.
-- Forks that need org-scoping: tighten SELECT with a JOIN against org_members.
-- Forks wanting public avatars: set public = true and revert SELECT policy.
UPDATE storage.buckets SET public = false WHERE id = 'avatars';

-- =============================================================================
-- 1b. Replace public SELECT with authenticated SELECT
-- =============================================================================
DROP POLICY IF EXISTS "Public read access" ON storage.objects;

CREATE POLICY "Authenticated users can view avatars"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'avatars');

-- Org-scoping pattern for forks:
--   CREATE POLICY "Org members can view avatars"
--   ON storage.objects FOR SELECT TO authenticated
--   USING (
--     bucket_id = 'avatars'
--     AND EXISTS (
--       SELECT 1 FROM public.org_members om
--       WHERE om.user_id = auth.uid()
--         AND om.org_id = (
--           SELECT p.org_id FROM public.profiles p
--           WHERE p.id::text = (storage.foldername(name))[1]
--         )
--     )
--   );

-- =============================================================================
-- 1c. Recreate INSERT/UPDATE/DELETE with storage.foldername()
-- =============================================================================
-- storage.foldername() is the canonical Supabase helper for extracting path
-- segments. Replaces split_part(name, '/', 1) for consistency with platform docs.

DROP POLICY IF EXISTS "User can upload own avatar" ON storage.objects;
DROP POLICY IF EXISTS "User can update own avatar" ON storage.objects;
DROP POLICY IF EXISTS "User can delete own avatar" ON storage.objects;

CREATE POLICY "User can upload own avatar"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "User can update own avatar"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "User can delete own avatar"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- =============================================================================
-- 1d. Create app-assets bucket (public, admin-write)
-- =============================================================================
-- Public bucket for branding, logos, OG images, favicons.
-- Anyone can read (served via CDN). Only admins can manage content.
-- Dependency: profiles.app_role column must exist (shipped in core tables migration).

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('app-assets', 'app-assets', true, 5242880, '{image/jpeg,image/png,image/webp,image/svg+xml,image/x-icon}')
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Anyone can view app assets"
ON storage.objects FOR SELECT
USING (bucket_id = 'app-assets');

CREATE POLICY "Admins can upload app assets"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'app-assets'
  AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND app_role = 'admin')
);

CREATE POLICY "Admins can update app assets"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'app-assets'
  AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND app_role = 'admin')
);

CREATE POLICY "Admins can delete app assets"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'app-assets'
  AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND app_role = 'admin')
);

-- =============================================================================
-- 1e. Data migration: convert full public URLs to relative paths
-- =============================================================================
-- Private buckets use signed URLs generated server-side. Existing avatar_url
-- values that contain the full public URL must be converted to relative paths
-- so createSignedUrl() receives only the path (e.g. "uuid/avatar.webp").
UPDATE public.profiles
SET avatar_url = regexp_replace(avatar_url, '^.*/storage/v1/object/public/avatars/', '')
WHERE avatar_url IS NOT NULL
  AND avatar_url LIKE '%/storage/v1/object/public/avatars/%';
