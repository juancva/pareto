-- ============================================================
-- Blueprint Boilerplate — Initial Schema
-- Base migration: enables extensions used across the boilerplate.
-- Custom tables (profiles, roles, tenants) come in Phase 1A.
-- ============================================================

-- moddatetime: auto-update updated_at columns via trigger
create extension if not exists moddatetime with schema extensions;
