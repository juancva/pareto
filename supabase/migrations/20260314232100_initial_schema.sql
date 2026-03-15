-- ============================================================
-- Blueprint Boilerplate — Initial Schema
-- Base migration: enables extensions used across the boilerplate.
-- Risk: SAFE (additive — extensions only)
-- ============================================================

-- moddatetime: auto-update updated_at columns via trigger
create extension if not exists moddatetime with schema extensions;

-- pg_trgm: trigram similarity for fast LIKE/ILIKE and fuzzy search
create extension if not exists pg_trgm with schema extensions;

-- pg_stat_statements: query performance monitoring
create extension if not exists pg_stat_statements;

-- index_advisor + hypopg: index recommendations (hosted Supabase only)
-- Guarded: local Docker doesn't have these extensions
DO $$ BEGIN
  CREATE EXTENSION IF NOT EXISTS hypopg;
  CREATE EXTENSION IF NOT EXISTS index_advisor;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'index_advisor/hypopg not available (local dev) — skipping';
END $$;
