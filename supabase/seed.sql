-- ============================================================
-- Blueprint Boilerplate — Seed Data
-- Idempotent: safe to run multiple times (INSERT ON CONFLICT DO NOTHING)
-- Runs automatically after migrations during `supabase db reset`
-- ============================================================

-- ===== ROLES (requires: Phase 1 — core tables migration) =====
-- These inserts will fail silently until the `roles` table exists.
-- Uncomment after creating the roles table in Phase 1.

-- INSERT INTO public.roles (name, description, is_system)
-- VALUES
--   ('admin',  'Full access to all resources and settings', true),
--   ('member', 'Standard user with access to core features', true),
--   ('viewer', 'Read-only access', true)
-- ON CONFLICT (name) DO NOTHING;

-- ===== APP SETTINGS (requires: Phase 1 — core tables migration) =====
-- Uncomment after creating the app_settings table in Phase 1.

-- INSERT INTO public.app_settings (key, value, type, description)
-- VALUES
--   ('app_name',            '"Blueprint"',          'string',  'Application display name'),
--   ('support_email',       '"support@example.com"','string',  'Support contact email'),
--   ('max_file_size_mb',    '10',                   'number',  'Maximum file upload size in MB'),
--   ('allow_registrations', 'true',                 'boolean', 'Whether new user registrations are allowed')
-- ON CONFLICT (key) DO NOTHING;

-- ===== TEST TENANT (requires: Phase 1 — multi-tenant migration) =====
-- Uncomment after creating the tenants table in Phase 1.

-- INSERT INTO public.tenants (id, name, slug, is_active)
-- VALUES
--   ('00000000-0000-0000-0000-000000000001', 'Test Organization', 'test-org', true)
-- ON CONFLICT (id) DO NOTHING;

-- ===== TEST USERS =====
-- Auth users cannot be seeded via SQL — they live in auth.users (managed by Supabase Auth).
-- Create test users via Studio (http://127.0.0.1:54323) or CLI:
--
--   Admin:   admin@test.com  / Password123!
--   Member:  member@test.com / Password123!
--   Viewer:  viewer@test.com / Password123!
--
-- After Phase 1, assign roles via user_roles table.
-- See docs/operations-sop/local-setup.md for full instructions.
