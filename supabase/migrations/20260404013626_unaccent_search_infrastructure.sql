-- Accent-insensitive search infrastructure: unaccent extension, immutable wrapper,
-- and functional GIN trigram indexes.
--
-- Problem: ILIKE search is case-insensitive but NOT accent-insensitive.
--   Searching "martinez" won't find "Martínez". For apps with Latin names,
--   this is a significant UX gap.
--
-- Solution: PostgreSQL's unaccent extension strips diacritics (é→e, ñ→n, ü→u).
--   An immutable wrapper function allows use in GIN index expressions.
--   All 6 existing GIN trgm indexes are recreated as functional indexes
--   on immutable_unaccent(column).
--
-- Risk: SAFE (new extension, new function, drop+recreate indexes)
-- Depends on: pg_trgm (enabled in initial schema)

-- ================================================================
-- 1. Enable unaccent extension
-- ================================================================
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

-- ================================================================
-- 2. Immutable wrapper function
-- ================================================================
-- Built-in unaccent() is STABLE (depends on dictionary files), so it
-- cannot be used in index expressions. This wrapper marks it IMMUTABLE,
-- which is the standard PostgreSQL pattern for functional indexes.
-- Uses one-argument form (default dictionary).
-- STRICT: returns NULL for NULL input (no extra NULL handling needed).
-- NOTE: IMMUTABLE is intentionally over-declared (underlying unaccent is STABLE).
-- This is the standard PG pattern for functional indexes. If the unaccent
-- dictionary is ever modified, run REINDEX on all *_trgm indexes.
CREATE OR REPLACE FUNCTION public.immutable_unaccent(text)
RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
SET search_path = extensions
AS $$ SELECT extensions.unaccent($1) $$;

COMMENT ON FUNCTION public.immutable_unaccent(text) IS
  'Immutable wrapper around unaccent() for use in GIN index expressions. Strips diacritics: é→e, ñ→n, ü→u. Returns NULL for NULL input (STRICT).';

-- Restrict to authenticated users (anon should not call utility functions).
-- GIN indexes still work because index expressions run as the table owner.
REVOKE ALL ON FUNCTION public.immutable_unaccent(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.immutable_unaccent(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.immutable_unaccent(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.immutable_unaccent(text) TO service_role;

-- ================================================================
-- 3. Recreate GIN trigram indexes as functional indexes
-- ================================================================
-- Drop existing raw-column indexes and recreate with immutable_unaccent().
-- This enables accent-insensitive search while preserving GIN BitmapOr.
-- On 1M rows, functional GIN creation is slower (one-time cost).

-- profiles indexes
DROP INDEX IF EXISTS idx_profiles_first_name_trgm;
DROP INDEX IF EXISTS idx_profiles_last_name_trgm;
DROP INDEX IF EXISTS idx_profiles_email_trgm;

CREATE INDEX idx_profiles_first_name_trgm
  ON public.profiles USING gin (public.immutable_unaccent(first_name) gin_trgm_ops);
CREATE INDEX idx_profiles_last_name_trgm
  ON public.profiles USING gin (public.immutable_unaccent(last_name) gin_trgm_ops);
CREATE INDEX idx_profiles_email_trgm
  ON public.profiles USING gin (public.immutable_unaccent(email) gin_trgm_ops);

-- audit_logs indexes: action, entity_type, entity_id are controlled values
-- (dot-notation constants, enum-like codes, UUIDs) that never contain accents.
-- Per accent-insensitive-search standard: "NOT needed for columns with
-- controlled values". Keep raw-column GIN indexes unchanged.
-- (These indexes were already created in 20260403225618; no drop/recreate needed.)
