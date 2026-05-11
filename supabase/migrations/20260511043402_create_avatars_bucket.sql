-- ============================================================================
-- Create avatars storage bucket
-- ============================================================================
--
-- The squashed baseline shipped RLS policies on storage.objects scoped to
-- bucket_id = 'avatars', but never created the bucket itself. Local dev got it
-- via supabase/config.toml [storage.buckets.avatars], but dev/staging/prod
-- never received it (config.toml is not applied by `supabase db push`).
--
-- This migration is idempotent and creates the bucket with the same limits
-- declared in config.toml so local and remote stay in sync.
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  false,
  5242880, -- 5 MiB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;
