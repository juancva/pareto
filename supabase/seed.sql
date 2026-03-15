-- ============================================================
-- Blueprint Boilerplate — Seed Data
-- Idempotent: safe to run multiple times (ON CONFLICT DO NOTHING)
-- Runs automatically after migrations during `supabase db reset`
-- ============================================================

-- ===== 1. DEFAULT TENANT =====

INSERT INTO tenants (id, name, slug)
VALUES ('00000000-0000-0000-0000-000000000001', 'Blueprint Dev', 'blueprint-dev')
ON CONFLICT (slug) DO NOTHING;

-- ===== 2. DEFAULT ROLES (scoped to default tenant) =====

INSERT INTO roles (tenant_id, name, description)
VALUES
  ('00000000-0000-0000-0000-000000000001', 'admin',  'Full access to all resources and settings'),
  ('00000000-0000-0000-0000-000000000001', 'member', 'Standard user with access to core features'),
  ('00000000-0000-0000-0000-000000000001', 'viewer', 'Read-only access')
ON CONFLICT (tenant_id, name) DO NOTHING;

-- ===== 3. DEFAULT APP SETTINGS (global — tenant_id IS NULL) =====

INSERT INTO app_settings (key, value, description)
VALUES
  ('app_name',      '"Blueprint"'::jsonb,          'Application display name'),
  ('support_email', '"support@example.com"'::jsonb, 'Support contact email')
ON CONFLICT (key) WHERE tenant_id IS NULL DO NOTHING;

-- ===== 4. TEST USERS =====
-- Auth users cannot be seeded via SQL — they live in auth.users (managed by Supabase Auth).
-- Create test users via Studio (http://127.0.0.1:54323) or the dashboard:
--
--   Admin:   admin@test.com  / Password123!
--   Member:  member@test.com / Password123!
--   Viewer:  viewer@test.com / Password123!
--
-- After seeding, assign roles via the user_roles table.
-- See docs/operations-sop/local-setup.md for full instructions.

-- ===== 5. SAMPLE SYSTEM LOG =====
SELECT log_event('info', 'seed', 'Blueprint boilerplate seeded successfully', '{"version": "1.0"}'::jsonb);
