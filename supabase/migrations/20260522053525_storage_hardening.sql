-- Storage Hardening (iter-11)
--
-- Defense-in-depth additions on top of the squashed baseline.
-- All changes are forward-only and idempotent at the catalog level.
--
-- 1. REVOKE EXECUTE FROM anon on storage RPCs (T2-5):
--    The squash inherited GRANT ALL TO anon from earlier development.
--    These RPCs require an authenticated session (caller's auth.uid()
--    drives ownership). Granting them to anon is privilege bloat; the
--    functions reject anon callers at the auth.uid() = NULL check, but
--    keeping the grant invites confused-deputy attempts. Per
--    agent-os/standards/database/function-security.md (least privilege).
--
-- 2. Composite partial index (T2-12):
--    The baseline ships idx_user_files_user_id (single column). The hot
--    read path is "list my files, newest first, exclude soft-deleted",
--    served by every file-list UI a fork ships. Replace the bare index
--    with a composite partial that covers ORDER BY created_at DESC
--    inside the same scan. The dropped index is a strict subset.
--
-- 3. Bucket CHECK constraint (T2-13):
--    Defense-in-depth against typoed buckets (e.g., "avatar" vs
--    "avatars") slipping through application-layer validation. Mirrors
--    the Deno/_shared ALLOWED_UPLOAD_BUCKETS set. Forks adding a new
--    bucket must drop and recreate this constraint with the new value.
--
-- 4. user_files in realtime publication (T2-11):
--    Template default for forks shipping file-list UI. Cost when no UI
--    consumes it: a publication row that fires 0 events. Benefit when a
--    fork ships a file feature: realtime works out of the box without
--    requiring the fork to discover the realtime-by-default rule the
--    hard way. Per agent-os/standards/supabase/realtime-by-default.md.

-- 1. REVOKE EXECUTE FROM anon
REVOKE EXECUTE ON FUNCTION public.create_user_file(text, text, text, bigint, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.confirm_user_file(uuid, text, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.soft_delete_user_file(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_valid_entity_type(text) FROM anon;

-- 2. Composite partial index (replaces bare single-column index)
DROP INDEX IF EXISTS public.idx_user_files_user_id;
CREATE INDEX IF NOT EXISTS idx_user_files_user_active
  ON public.user_files (user_id, created_at DESC)
  WHERE deleted_at IS NULL;

-- 3. Bucket allowlist CHECK constraint
ALTER TABLE public.user_files
  DROP CONSTRAINT IF EXISTS chk_user_files_bucket;
ALTER TABLE public.user_files
  ADD CONSTRAINT chk_user_files_bucket
  CHECK (bucket IN ('files', 'temp', 'avatars', 'app-assets'));

-- 4. Add user_files to supabase_realtime publication (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'user_files'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_files;
  END IF;
END $$;
