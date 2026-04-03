-- ============================================================
-- Blueprint Boilerplate — Seed Data
-- Idempotent: safe to run multiple times (ON CONFLICT DO NOTHING/UPDATE)
-- Runs automatically after migrations during `supabase db reset`
-- ============================================================

-- ===== 1. ORGANIZATIONS =====

INSERT INTO organizations (id, name, slug, is_name_custom)
VALUES
  ('00000000-0000-0000-0000-000000000001', 'Northwind', 'northwind', true),
  ('00000000-0000-0000-0000-000000000002', 'Acme', 'acme', true)
ON CONFLICT (slug) DO NOTHING;

-- ===== 2. DEFAULT APP SETTINGS (global) =====

INSERT INTO app_settings (key, value, description, value_type, is_public)
VALUES
  ('app_name',      '"Blueprint"'::jsonb,          'Application display name',  'string', true),
  ('support_email', '"support@example.com"'::jsonb, 'Support contact email',    'string', false)
ON CONFLICT (key) DO NOTHING;

-- ===== 3. TEST USERS =====
-- WARNING: Direct auth.users inserts depend on Supabase internal schema.
-- Check compatibility after CLI version upgrades.
--
-- UUID mapping:
--   ...0010 = admin@test.com  (app_role: admin,    org_role: owner  in Northwind)
--   ...0011 = owner@test.com  (app_role: standard, org_role: owner  in Acme)
--   ...0012 = member@test.com (app_role: standard, org_role: member in Northwind)

-- Disable all triggers (auto_create_profile + audit triggers) during seed
SET session_replication_role = 'replica';

-- 3a. Insert auth.users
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
    '{"first_name": "App Admin", "last_name": "Test"}'::jsonb,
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
    'owner@test.com',
    extensions.crypt('Password123!', extensions.gen_salt('bf')),
    now(),
    '{"provider": "email", "providers": ["email"]}'::jsonb,
    '{"first_name": "Standard Org Owner", "last_name": "Test"}'::jsonb,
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
    '00000000-0000-0000-0000-000000000012',
    '00000000-0000-0000-0000-000000000000',
    'member@test.com',
    extensions.crypt('Password123!', extensions.gen_salt('bf')),
    now(),
    '{"provider": "email", "providers": ["email"]}'::jsonb,
    '{"first_name": "Standard Org Member", "last_name": "Test"}'::jsonb,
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

-- 3b. Insert auth.identities (required for email/password login)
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
    '{"sub": "00000000-0000-0000-0000-000000000011", "email": "owner@test.com"}'::jsonb,
    'email', '00000000-0000-0000-0000-000000000011',
    now(), now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000012',
    '00000000-0000-0000-0000-000000000012',
    '{"sub": "00000000-0000-0000-0000-000000000012", "email": "member@test.com"}'::jsonb,
    'email', '00000000-0000-0000-0000-000000000012',
    now(), now(), now()
  )
ON CONFLICT (id) DO NOTHING;

-- 3c. Insert profiles (column order matches semantic grouping)
INSERT INTO profiles (
  id, email, first_name, last_name, app_role,
  organization_id, org_role
)
VALUES
  (
    '00000000-0000-0000-0000-000000000010',
    'admin@test.com', 'App Admin', 'Test', 'admin',
    '00000000-0000-0000-0000-000000000001', 'owner'
  ),
  (
    '00000000-0000-0000-0000-000000000011',
    'owner@test.com', 'Standard Org Owner', 'Test', 'standard',
    '00000000-0000-0000-0000-000000000002', 'owner'
  ),
  (
    '00000000-0000-0000-0000-000000000012',
    'member@test.com', 'Standard Org Member', 'Test', 'standard',
    '00000000-0000-0000-0000-000000000001', 'member'
  )
ON CONFLICT (id) DO NOTHING;

-- Re-enable all triggers
SET session_replication_role = 'origin';

-- ===== 4. SAMPLE SYSTEM LOG =====
-- log_event() is restricted to service_role only. This works because seeds run as postgres superuser.
SELECT log_event('info', 'seed', 'Blueprint boilerplate seeded: 2 orgs, 2 settings, 3 test users', '{"version": "1.0"}'::jsonb);

-- ===== 5. AUDIT LOG FIXTURES (/admin/audit-logs: pagination + filters) =====
-- ~1000 rows, deterministic timestamps spread over ~21 days, all filter dropdown actions/entities.
-- Idempotent: wipe prior bulk seed rows then re-insert (safe on every db reset).
-- Omit in production hosted DB unless you want demo noise (copy only if needed).

DELETE FROM public.audit_logs WHERE entity_id LIKE 'seed-audit-bulk-%';

INSERT INTO public.audit_logs (
  user_id,
  action,
  entity_type,
  entity_id,
  before_data,
  after_data,
  ip_address,
  created_at
)
SELECT
  (ARRAY[
    '00000000-0000-0000-0000-000000000010'::uuid,
    '00000000-0000-0000-0000-000000000011'::uuid,
    '00000000-0000-0000-0000-000000000012'::uuid,
    NULL::uuid
  ])[1 + ((gs.n - 1) % 4)],
  (ARRAY[
    'profile.created',
    'user.profile_updated',
    'user.signup',
    'user.deactivated',
    'user.reactivated',
    'user.role_changed',
    'setting.updated'
  ])[1 + ((gs.n - 1) % 7)],
  (ARRAY['user', 'setting', 'organization'])[1 + ((gs.n - 1) % 3)],
  'seed-audit-bulk-' || lpad(gs.n::text, 6, '0'),
  jsonb_build_object('seed', true, 'seq', gs.n, 'field', 'before'),
  jsonb_build_object('seed', true, 'seq', gs.n, 'field', 'after'),
  '192.168.' || (1 + ((gs.n - 1) % 3))::text || '.' || (1 + ((gs.n - 1) % 200))::text,
  (timestamptz '2025-11-01 08:00:00+00') + ((gs.n - 1) * interval '30 minutes')
FROM generate_series(1, 1000) AS gs(n);
