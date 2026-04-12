-- ============================================================
-- Blueprint Boilerplate — Seed Data
-- Idempotent: safe to run multiple times (ON CONFLICT DO NOTHING/UPDATE)
-- Runs automatically after migrations during `supabase db reset`
-- ============================================================

-- ===== 1. ORGANIZATIONS =====

INSERT INTO organizations (id, name, slug, is_name_custom, brand_settings)
VALUES
  ('00000000-0000-0000-0000-000000000001', 'Northwind', 'northwind', true,
    '{"appName":"Northwind","primaryColor":"#2563EB","fontFamily":"Inter","borderRadius":8,"logoPath":null}'::jsonb),
  ('00000000-0000-0000-0000-000000000002', 'Acme', 'acme', true, NULL)
ON CONFLICT (slug) DO NOTHING;

-- ===== 2. DEFAULT APP SETTINGS (global) =====

INSERT INTO app_settings (key, value, description, value_type, is_public)
VALUES
  ('app_name',      '"Blueprint"'::jsonb,          'Application display name',  'string', true),
  ('support_email', '"support@example.com"'::jsonb, 'Support contact email',    'string', true),
  ('alert_email',   '"juancamilovasquezardila@gmail.com"'::jsonb, 'Internal recipient for pipeline/system alerts (local dev)', 'string', false)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, description = EXCLUDED.description;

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

-- ===== 3d. BULK USERS (10,000 for performance testing) =====
-- Generates 10K users across both orgs. ~1% admin, 99% standard.
-- Cleanup + re-insert pattern for idempotency.

DELETE FROM public.profiles WHERE email LIKE 'bulk-%@test.com';
DELETE FROM auth.identities WHERE identity_data->>'email' LIKE 'bulk-%@test.com';
DELETE FROM auth.users WHERE email LIKE 'bulk-%@test.com';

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
SELECT
  gen_random_uuid(),
  '00000000-0000-0000-0000-000000000000'::uuid,
  'bulk-' || lpad(n::text, 5, '0') || '@test.com',
  extensions.crypt('Password123!', extensions.gen_salt('bf')),
  now(),
  '{"provider": "email", "providers": ["email"]}'::jsonb,
  jsonb_build_object(
    'first_name', 'User' || lpad(n::text, 5, '0'),
    'last_name',  (ARRAY['Smith','Johnson','Williams','Brown','Jones','García','Miller','Davis','Rodríguez','Martínez','Hernández','López','González','Pérez','Ramírez','Sánchez','Jiménez','Muñoz','Núñez','Torres'])[1 + ((n - 1) % 20)]
  ),
  'authenticated', 'authenticated',
  now(), now(),
  '', '',
  '', '', '',
  0,
  NULL, '', '',
  '',
  false, false
FROM generate_series(1, 10000) AS gs(n);

-- 3e. Insert profiles for bulk users (read IDs back from auth.users)
INSERT INTO profiles (
  id, email, first_name, last_name, app_role,
  organization_id, org_role
)
SELECT
  u.id,
  u.email,
  u.raw_user_meta_data->>'first_name',
  u.raw_user_meta_data->>'last_name',
  CASE WHEN ROW_NUMBER() OVER (ORDER BY u.created_at, u.id) <= 100 THEN 'admin' ELSE 'standard' END,
  CASE WHEN ROW_NUMBER() OVER (ORDER BY u.created_at, u.id) % 2 = 0
    THEN '00000000-0000-0000-0000-000000000001'::uuid
    ELSE '00000000-0000-0000-0000-000000000002'::uuid
  END,
  'member'
FROM auth.users u
WHERE u.email LIKE 'bulk-%@test.com'
ON CONFLICT (id) DO NOTHING;

-- Re-enable all triggers
SET session_replication_role = 'origin';

-- ===== 4. SAMPLE SYSTEM LOG =====
-- log_event() is restricted to service_role only. This works because seeds run as postgres superuser.
SELECT log_event('info', 'seed', 'Blueprint boilerplate seeded: 2 orgs, 2 settings, 10003 users', '{"version": "2.0"}'::jsonb);

-- ===== 5. AUDIT LOG FIXTURES (/admin/audit-logs) =====
-- Small sample (50 rows) for functional testing. For bulk performance testing
-- (100K+ rows), run: scripts/seed-bulk-audit-logs.sh

DELETE FROM public.audit_logs WHERE entity_id LIKE 'seed-audit-%';

WITH bulk_ids AS (
  SELECT array_agg(id ORDER BY id) AS ids
  FROM auth.users
  WHERE email LIKE 'bulk-%@test.com'
)
INSERT INTO public.audit_logs (
  user_id, action, entity_type, entity_id,
  before_data, after_data, ip_address, created_at
)
SELECT
  CASE WHEN gs.n % 20 = 0 THEN NULL
  ELSE b.ids[1 + ((gs.n - 1) % array_length(b.ids, 1))]
  END,
  (ARRAY[
    'profile.created', 'user.profile_updated', 'user.signup',
    'user.deactivated', 'user.reactivated', 'user.role_changed',
    'setting.updated'
  ])[1 + ((gs.n - 1) % 7)],
  (ARRAY['user', 'setting', 'organization'])[1 + ((gs.n - 1) % 3)],
  'seed-audit-' || lpad(gs.n::text, 4, '0'),
  jsonb_build_object('seed', true, 'seq', gs.n),
  jsonb_build_object('seed', true, 'seq', gs.n),
  '192.168.1.' || (1 + ((gs.n - 1) % 200))::text,
  now() - ((50 - gs.n) * interval '2 hours')
FROM generate_series(1, 50) AS gs(n)
CROSS JOIN bulk_ids b;

-- ===== 8. LEGAL PAGES (default published content) =====
-- Published by default so forks show working legal pages out-of-the-box.
-- Replace placeholder content with real legal text before going to production.

INSERT INTO legal_pages (slug, title, content_html, is_published, published_at, created_by, updated_by)
VALUES
  (
    'terms',
    'Terms of Service',
    '<h2>Terms of Service</h2><p>This is a placeholder Terms of Service. Replace this content with your actual terms before going to production.</p><p>Last updated: ' || to_char(now(), 'Month DD, YYYY') || '</p>',
    true,
    now(),
    '00000000-0000-0000-0000-000000000010',
    '00000000-0000-0000-0000-000000000010'
  ),
  (
    'privacy',
    'Privacy Policy',
    '<h2>Privacy Policy</h2><p>This is a placeholder Privacy Policy. Replace this content with your actual privacy policy before going to production.</p><p>Last updated: ' || to_char(now(), 'Month DD, YYYY') || '</p>',
    true,
    now(),
    '00000000-0000-0000-0000-000000000010',
    '00000000-0000-0000-0000-000000000010'
  )
ON CONFLICT (slug) DO UPDATE SET
  is_published = EXCLUDED.is_published,
  published_at = COALESCE(legal_pages.published_at, EXCLUDED.published_at);
