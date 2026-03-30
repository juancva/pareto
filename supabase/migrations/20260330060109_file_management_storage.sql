-- Migration: File Management Storage Infrastructure
-- Purpose: Create files + temp buckets, user_files tracking table, RLS policies, indexes
-- Consumer: lib/storage/ (future file upload utilities)

-- =============================================================================
-- 1. Create "files" bucket (private, 50MB, generic user uploads)
-- =============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'files',
  'files',
  false,
  52428800,
  '{application/pdf,image/jpeg,image/png,image/webp,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet}'
)
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- 2. Create "temp" bucket (private, 50MB, staging area for unconfirmed uploads)
-- =============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'temp',
  'temp',
  false,
  52428800,
  '{application/pdf,image/jpeg,image/png,image/webp,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet}'
)
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- 3. RLS policies for "files" bucket (4 policies, owner-only via foldername)
-- =============================================================================
-- Path pattern: {user_id}/{entity_type}/{uuid}.{ext}
-- foldername(name)[1] extracts the first path segment (user_id)

CREATE POLICY "files_select"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

CREATE POLICY "files_insert"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

CREATE POLICY "files_update"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

CREATE POLICY "files_delete"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'files'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

-- =============================================================================
-- 4. RLS policies for "temp" bucket (4 policies, owner-only via foldername)
-- =============================================================================

CREATE POLICY "temp_select"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'temp'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

CREATE POLICY "temp_insert"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'temp'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

CREATE POLICY "temp_update"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'temp'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

CREATE POLICY "temp_delete"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'temp'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

-- =============================================================================
-- 5. Create user_files tracking table
-- =============================================================================

CREATE TABLE public.user_files (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bucket        text        NOT NULL DEFAULT 'files',
  storage_path  text        NOT NULL,
  file_name     text        NOT NULL,
  file_size     bigint      NOT NULL,
  mime_type     text        NOT NULL,
  entity_type   text,
  entity_id     uuid,
  is_confirmed  boolean     NOT NULL DEFAULT true,
  confirmed_at  timestamptz,

  -- Audit fields (standard 6-column pattern)
  created_at    timestamptz NOT NULL DEFAULT now(),
  created_by    uuid        REFERENCES auth.users(id),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  updated_by    uuid        REFERENCES auth.users(id),
  deleted_at    timestamptz,
  deleted_by    uuid        REFERENCES auth.users(id)
);

COMMENT ON TABLE public.user_files IS
  'Tracks uploaded files across storage buckets with metadata and confirmation status.';

-- =============================================================================
-- 6. Enable RLS on user_files
-- =============================================================================

ALTER TABLE public.user_files ENABLE ROW LEVEL SECURITY;

-- Owner-only CRUD (4 policies with INSERT/UPDATE parity)

CREATE POLICY "user_files_select"
ON public.user_files FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY "user_files_insert"
ON public.user_files FOR INSERT
TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "user_files_update"
ON public.user_files FOR UPDATE
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY "user_files_delete"
ON public.user_files FOR DELETE
TO authenticated
USING (user_id = (SELECT auth.uid()));

-- =============================================================================
-- 7. Indexes
-- =============================================================================

-- user_id: used in RLS policies and common query filter
CREATE INDEX idx_user_files_user_id
ON public.user_files (user_id);

-- (entity_type, entity_id) for confirmed files: lookup files attached to an entity
CREATE INDEX idx_user_files_entity
ON public.user_files (entity_type, entity_id)
WHERE is_confirmed = true;

-- created_at for unconfirmed files: cleanup job finds stale temp uploads
CREATE INDEX idx_user_files_unconfirmed
ON public.user_files (created_at)
WHERE is_confirmed = false;

-- =============================================================================
-- 8. Audit trigger (reuses existing set_updated_at function)
-- =============================================================================

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.user_files
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
