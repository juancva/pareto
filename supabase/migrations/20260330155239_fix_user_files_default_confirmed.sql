-- Migration: Fix is_confirmed default to match application behavior
-- The upload flow always inserts is_confirmed=false; default should match.
-- Also adds soft-delete filter to SELECT policy.

ALTER TABLE public.user_files
  ALTER COLUMN is_confirmed SET DEFAULT false;

-- Update SELECT policy to exclude soft-deleted rows
DROP POLICY IF EXISTS "user_files_select" ON public.user_files;
CREATE POLICY "user_files_select"
ON public.user_files FOR SELECT
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND deleted_at IS NULL
);
