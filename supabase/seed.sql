-- ============================================================
-- Blueprint Boilerplate — Seed Data
-- Idempotent: safe to run multiple times (ON CONFLICT DO NOTHING/UPDATE)
-- Runs automatically after migrations during `supabase db reset`
-- ============================================================

-- ===== 1. DEFAULT ORGANIZATION =====

INSERT INTO organizations (id, name, slug, is_name_custom)
VALUES ('00000000-0000-0000-0000-000000000001', 'Blueprint Dev', 'blueprint-dev', true)
ON CONFLICT (slug) DO NOTHING;

-- ===== 2. DEFAULT ROLES (global — no org FK) =====

INSERT INTO roles (slug, name, description)
VALUES
  ('owner',  'Owner',  'Full organization control, can delete org'),
  ('admin',  'Admin',  'Manage members, settings, and content'),
  ('member', 'Member', 'Standard access, can create and edit own content')
ON CONFLICT (slug) DO NOTHING;

-- ===== 3. DEFAULT APP SETTINGS (global) =====

INSERT INTO app_settings (key, value, description, value_type, is_public)
VALUES
  ('app_name',      '"Blueprint"'::jsonb,          'Application display name',  'string', true),
  ('support_email', '"support@example.com"'::jsonb, 'Support contact email',    'string', false)
ON CONFLICT (key) DO NOTHING;

-- ===== 4. TEST USERS =====
-- Auth users cannot be seeded via SQL — they live in auth.users (managed by Supabase Auth).
-- Create test users via Studio (http://127.0.0.1:54323) or the dashboard:
--
--   Admin:   admin@test.com  / Password123!
--   Member:  member@test.com / Password123!
--
-- After creating users, assign them to the default organization:
--   UPDATE profiles SET organization_id = '00000000-0000-0000-0000-000000000001' WHERE email = 'admin@test.com';
--   UPDATE profiles SET role = 'admin' WHERE email = 'admin@test.com';
--
-- Then assign org-level roles via user_roles.
-- See docs/operations-sop/local-setup.md for full instructions.

-- ===== 5. SAMPLE SYSTEM LOG =====
-- log_event() is restricted to service_role only. This works because seeds run as postgres superuser.
SELECT log_event('info', 'seed', 'Blueprint boilerplate seeded successfully', '{"version": "1.0"}'::jsonb);
