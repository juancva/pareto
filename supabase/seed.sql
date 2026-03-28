-- ============================================================
-- Blueprint Boilerplate — Seed Data
-- Idempotent: safe to run multiple times (ON CONFLICT DO NOTHING/UPDATE)
-- Runs automatically after migrations during `supabase db reset`
-- ============================================================

-- ===== 1. DEFAULT ORGANIZATION =====

INSERT INTO organizations (id, name, slug, is_name_custom)
VALUES ('00000000-0000-0000-0000-000000000001', 'Blueprint Dev', 'blueprint-dev', true)
ON CONFLICT (slug) DO NOTHING;

-- ===== 2. DEFAULT ROLES (global, no org FK) =====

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
-- WARNING: Direct auth.users inserts depend on Supabase internal schema.
-- Check compatibility after CLI version upgrades.
--
-- Credentials:
--   admin@test.com  / Password123!  (role: admin, org role: owner)
--   member@test.com / Password123!  (role: standard, org role: member)

-- Disable all triggers (auto_create_profile + audit triggers) during seed
SET session_replication_role = 'replica';

-- 4a. Insert auth.users
-- All varchar token/change columns must be '' (not NULL) for GoTrue scanning
INSERT INTO auth.users (
  id, instance_id, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, aud, role,
  created_at, updated_at,
  confirmation_token, recovery_token,
  email_change, email_change_token_new, email_change_token_current,
  email_change_confirm_status,
  phone, phone_change, phone_change_token,
  reauthentication_token,
  is_sso_user, is_anonymous
)
VALUES
  (
    '00000000-0000-0000-0000-000000000010',
    '00000000-0000-0000-0000-000000000000',
    'admin@test.com',
    extensions.crypt('Password123!', extensions.gen_salt('bf')),
    now(),
    '{"provider": "email", "providers": ["email"]}'::jsonb,
    '{"first_name": "Admin", "last_name": "Test"}'::jsonb,
    'authenticated', 'authenticated',
    now(), now(),
    '', '',
    '', '', '',
    0,
    NULL, '', '',
    '',
    false, false
  ),
  (
    '00000000-0000-0000-0000-000000000011',
    '00000000-0000-0000-0000-000000000000',
    'member@test.com',
    extensions.crypt('Password123!', extensions.gen_salt('bf')),
    now(),
    '{"provider": "email", "providers": ["email"]}'::jsonb,
    '{"first_name": "Member", "last_name": "Test"}'::jsonb,
    'authenticated', 'authenticated',
    now(), now(),
    '', '',
    '', '', '',
    0,
    NULL, '', '',
    '',
    false, false
  )
ON CONFLICT (id) DO NOTHING;

-- 4b. Insert auth.identities (required for email/password login)
INSERT INTO auth.identities (
  id, user_id, identity_data, provider, provider_id,
  last_sign_in_at, created_at, updated_at
)
VALUES
  (
    '00000000-0000-0000-0000-000000000010',
    '00000000-0000-0000-0000-000000000010',
    '{"sub": "00000000-0000-0000-0000-000000000010", "email": "admin@test.com"}'::jsonb,
    'email', '00000000-0000-0000-0000-000000000010',
    now(), now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000011',
    '00000000-0000-0000-0000-000000000011',
    '{"sub": "00000000-0000-0000-0000-000000000011", "email": "member@test.com"}'::jsonb,
    'email', '00000000-0000-0000-0000-000000000011',
    now(), now(), now()
  )
ON CONFLICT (id) DO NOTHING;

-- 4c. Insert profiles (linked to Blueprint Dev org)
INSERT INTO profiles (id, organization_id, email, first_name, last_name, role)
VALUES
  (
    '00000000-0000-0000-0000-000000000010',
    '00000000-0000-0000-0000-000000000001',
    'admin@test.com', 'Admin', 'Test', 'admin'
  ),
  (
    '00000000-0000-0000-0000-000000000011',
    '00000000-0000-0000-0000-000000000001',
    'member@test.com', 'Member', 'Test', 'standard'
  )
ON CONFLICT (id) DO NOTHING;

-- 4d. Insert user_roles (admin=owner, member=member)
INSERT INTO user_roles (user_id, role_id, organization_id)
VALUES
  (
    '00000000-0000-0000-0000-000000000010',
    (SELECT id FROM roles WHERE slug = 'owner'),
    '00000000-0000-0000-0000-000000000001'
  ),
  (
    '00000000-0000-0000-0000-000000000011',
    (SELECT id FROM roles WHERE slug = 'member'),
    '00000000-0000-0000-0000-000000000001'
  )
ON CONFLICT (user_id, role_id, organization_id) DO NOTHING;

-- Re-enable all triggers
SET session_replication_role = 'origin';

-- ===== 5. SAMPLE SYSTEM LOG =====
-- log_event() is restricted to service_role only. This works because seeds run as postgres superuser.
SELECT log_event('info', 'seed', 'Blueprint boilerplate seeded: 1 org, 3 roles, 2 settings, 2 test users', '{"version": "1.0"}'::jsonb);
