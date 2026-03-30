-- Migration: Add WITH CHECK to UPDATE policies (INSERT/UPDATE parity)
-- Prevents users from reassigning ownership via UPDATE on storage.objects and user_files

-- =============================================================================
-- 1. Fix storage.objects UPDATE policies (files + temp buckets)
-- =============================================================================

DROP POLICY IF EXISTS "files_update" ON storage.objects;
CREATE POLICY "files_update"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
)
WITH CHECK (
  bucket_id = 'files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS "temp_update" ON storage.objects;
CREATE POLICY "temp_update"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'temp'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
)
WITH CHECK (
  bucket_id = 'temp'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

-- =============================================================================
-- 2. Fix user_files UPDATE policy
-- =============================================================================

DROP POLICY IF EXISTS "user_files_update" ON public.user_files;
CREATE POLICY "user_files_update"
ON public.user_files FOR UPDATE
TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));
