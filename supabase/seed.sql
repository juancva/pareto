-- ============================================================
-- Pareto Boilerplate — Seed Data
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
  ('app_name',      '"Pareto"'::jsonb,          'Application display name',  'string', true),
  ('support_email', '"support@example.com"'::jsonb, 'Support contact email',    'string', true),
  ('alert_email',   '"alerts@example.com"'::jsonb, 'Internal recipient for pipeline/system alerts (replace on fork)', 'string', false),
  -- Relative path resolved to absolute by getBrand via NEXT_PUBLIC_SITE_URL.
  -- Fork: replace with an absolute CDN URL (https://...) to host logo externally.
  ('logo_url',       '"/email-logo.png"'::jsonb, 'Hosted brand logo URL for emails. Relative paths resolved by getBrand via NEXT_PUBLIC_SITE_URL. Empty = wordmark fallback.',  'string', true),
  ('postal_address', '""'::jsonb, 'Physical mailing address for email footers (CAN-SPAM compliance). Empty = omit footer address.',               'string', true)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, description = EXCLUDED.description;

-- ===== 3. TEST USERS =====
-- WARNING: Direct auth.users inserts depend on Supabase internal schema.
-- Check compatibility after CLI version upgrades.
--
-- UUID mapping:
--   ...0010 = admin@example.com  (app_role: admin,    org_role: owner  in Northwind)
--   ...0011 = owner@example.com  (app_role: standard, org_role: owner  in Acme)
--   ...0012 = member@example.com (app_role: standard, org_role: member in Northwind)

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
    'admin@example.com',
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
    'owner@example.com',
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
    'member@example.com',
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
    '{"sub": "00000000-0000-0000-0000-000000000010", "email": "admin@example.com"}'::jsonb,
    'email', '00000000-0000-0000-0000-000000000010',
    now(), now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000011',
    '00000000-0000-0000-0000-000000000011',
    '{"sub": "00000000-0000-0000-0000-000000000011", "email": "owner@example.com"}'::jsonb,
    'email', '00000000-0000-0000-0000-000000000011',
    now(), now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000012',
    '00000000-0000-0000-0000-000000000012',
    '{"sub": "00000000-0000-0000-0000-000000000012", "email": "member@example.com"}'::jsonb,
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
    'admin@example.com', 'App Admin', 'Test', 'admin',
    '00000000-0000-0000-0000-000000000001', 'owner'
  ),
  (
    '00000000-0000-0000-0000-000000000011',
    'owner@example.com', 'Standard Org Owner', 'Test', 'standard',
    '00000000-0000-0000-0000-000000000002', 'owner'
  ),
  (
    '00000000-0000-0000-0000-000000000012',
    'member@example.com', 'Standard Org Member', 'Test', 'standard',
    '00000000-0000-0000-0000-000000000001', 'member'
  )
ON CONFLICT (id) DO NOTHING;

-- ===== 3d. BULK USERS (10,000 for performance testing) =====
-- Generates 10K users across both orgs. ~1% admin, 99% standard.
-- Cleanup + re-insert pattern for idempotency.

DELETE FROM public.profiles WHERE email LIKE 'bulk-%@example.com';
DELETE FROM auth.identities WHERE identity_data->>'email' LIKE 'bulk-%@example.com';
DELETE FROM auth.users WHERE email LIKE 'bulk-%@example.com';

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
  'bulk-' || lpad(n::text, 5, '0') || '@example.com',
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
WHERE u.email LIKE 'bulk-%@example.com'
ON CONFLICT (id) DO NOTHING;

-- Re-enable all triggers
SET session_replication_role = 'origin';

-- ===== 4. SAMPLE SYSTEM LOG =====
-- log_event() is restricted to service_role only. This works because seeds run as postgres superuser.
SELECT log_event('info', 'seed', 'Pareto boilerplate seeded: 2 orgs, 2 settings, 10003 users', '{"version": "2.0"}'::jsonb);

-- ===== 5. AUDIT LOG FIXTURES (/admin/audit-logs) =====
-- Small sample (50 rows) for functional testing. For bulk performance testing
-- (100K+ rows), run: scripts/seed-bulk-audit-logs.sh

DELETE FROM public.audit_logs WHERE entity_id LIKE 'seed-audit-%';

WITH bulk_ids AS (
  SELECT array_agg(id ORDER BY id) AS ids
  FROM auth.users
  WHERE email LIKE 'bulk-%@example.com'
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
-- Replace [App Name], [Company Name], [Jurisdiction], [Contact Email], [Website URL]
-- with real values before going to production.

INSERT INTO legal_pages (slug, title, content_html, is_published, published_at, created_by, updated_by)
VALUES
  (
    'terms',
    'Terms of Service',
    $terms$<p><strong>Important:</strong> This document is a template provided for convenience and does not constitute legal advice. Please consult a qualified attorney to ensure these terms meet your specific legal requirements.</p>

<h3>1. Acceptance of Terms</h3>
<p>By accessing or using [App Name] (the "Service"), you agree to be bound by these Terms of Service ("Terms"). If you do not agree to these Terms, you may not access or use the Service. We may update these Terms from time to time, and your continued use of the Service after any changes constitutes acceptance of the revised Terms.</p>

<h3>2. Description of Service</h3>
<p>[App Name] is a web-based application operated by [Company Name] ("we", "us", or "our"). The Service provides [brief description of what the app does]. We reserve the right to modify, suspend, or discontinue any part of the Service at any time, with or without notice.</p>

<h3>3. User Accounts</h3>
<p>To access certain features of the Service, you must create an account. You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account. You agree to provide accurate, current, and complete information during registration and to update such information as necessary. You must notify us immediately of any unauthorized use of your account.</p>

<h3>4. Acceptable Use</h3>
<p>You agree not to use the Service for any unlawful purpose or in any way that could damage, disable, or impair the Service. Specifically, you agree not to:</p>
<ul>
<li>Upload or transmit any content that is illegal, harmful, threatening, abusive, defamatory, or otherwise objectionable</li>
<li>Attempt to gain unauthorized access to any part of the Service, other accounts, or computer systems</li>
<li>Use the Service to transmit spam, chain letters, or other unsolicited communications</li>
<li>Interfere with or disrupt the integrity or performance of the Service</li>
<li>Reverse engineer, decompile, or disassemble any part of the Service</li>
<li>Use automated means (bots, scrapers, crawlers) to access the Service without our written permission</li>
</ul>

<h3>5. Intellectual Property</h3>
<p>The Service and its original content (excluding content provided by users) are and shall remain the exclusive property of [Company Name] and its licensors. The Service is protected by copyright, trademark, and other laws. Our trademarks may not be used without our prior written consent. You retain ownership of any content you submit through the Service, but you grant us a limited license to use, store, and display such content as necessary to operate the Service.</p>

<h3>6. Payments and Subscriptions</h3>
<p>Certain features of the Service may require a paid subscription. By subscribing, you agree to pay all applicable fees as described at the time of purchase. Subscription fees are billed in advance on a recurring basis (monthly or annually, depending on your plan). You may cancel your subscription at any time, but refunds are only provided as required by applicable law. We reserve the right to change our pricing with reasonable notice.</p>

<h3>7. Disclaimers</h3>
<p>The Service is provided on an "AS IS" and "AS AVAILABLE" basis, without warranties of any kind, either express or implied, including but not limited to implied warranties of merchantability, fitness for a particular purpose, and non-infringement. We do not warrant that the Service will be uninterrupted, secure, or error-free, or that any defects will be corrected. Your use of the Service is at your sole risk.</p>

<h3>8. Limitation of Liability</h3>
<p>To the maximum extent permitted by applicable law, [Company Name] and its officers, directors, employees, and agents shall not be liable for any indirect, incidental, special, consequential, or punitive damages, or any loss of profits or revenues, whether incurred directly or indirectly, or any loss of data, use, goodwill, or other intangible losses resulting from your use of the Service. Our total liability for any claim arising out of or relating to these Terms or the Service shall not exceed the amount you paid us in the twelve (12) months preceding the claim.</p>

<h3>9. Indemnification</h3>
<p>You agree to defend, indemnify, and hold harmless [Company Name] and its officers, directors, employees, and agents from and against any claims, liabilities, damages, losses, and expenses (including reasonable legal fees) arising out of or in any way connected with your access to or use of the Service, your violation of these Terms, or your violation of any third-party rights.</p>

<h3>10. Termination</h3>
<p>We may terminate or suspend your account and access to the Service immediately, without prior notice, for any reason, including if you breach these Terms. Upon termination, your right to use the Service ceases immediately. You may terminate your account at any time by contacting us or using the account settings. All provisions of these Terms that by their nature should survive termination shall survive, including ownership provisions, warranty disclaimers, indemnity, and limitations of liability.</p>

<h3>11. Governing Law</h3>
<p>These Terms shall be governed by and construed in accordance with the laws of [Jurisdiction], without regard to its conflict of law provisions. Any disputes arising from these Terms or the Service shall be resolved in the courts located in [Jurisdiction]. If any provision of these Terms is found to be unenforceable, the remaining provisions shall continue in full force and effect.</p>

<h3>12. Changes to These Terms</h3>
<p>We reserve the right to modify these Terms at any time. When we make changes, we will update the "Last updated" date at the top of this page and, for material changes, we will notify you through the Service or by email. Your continued use of the Service after any changes become effective constitutes your acceptance of the revised Terms.</p>

<h3>13. Contact Us</h3>
<p>If you have any questions about these Terms, please contact us at:</p>
<ul>
<li><strong>Email:</strong> [Contact Email]</li>
<li><strong>Website:</strong> [Website URL]</li>
<li><strong>Company:</strong> [Company Name]</li>
</ul>$terms$,
    true,
    now(),
    '00000000-0000-0000-0000-000000000010',
    '00000000-0000-0000-0000-000000000010'
  ),
  (
    'privacy',
    'Privacy Policy',
    $privacy$<p><strong>Important:</strong> This document is a template provided for convenience and does not constitute legal advice. Please consult a qualified attorney to ensure this policy meets your specific legal requirements, particularly regarding GDPR, CCPA, and other applicable data protection regulations.</p>

<h3>1. Introduction</h3>
<p>[Company Name] ("we", "us", or "our") operates [App Name] (the "Service"). This Privacy Policy explains how we collect, use, disclose, and safeguard your personal information when you use our Service. We are committed to protecting your privacy and handling your data responsibly. By using the Service, you consent to the practices described in this policy.</p>

<h3>2. Information We Collect</h3>
<p>We collect the following types of information:</p>
<ul>
<li><strong>Account Information:</strong> When you create an account, we collect your name, email address, and password. You may also provide additional profile information such as a profile picture or phone number.</li>
<li><strong>Usage Data:</strong> We automatically collect information about how you interact with the Service, including pages visited, features used, actions taken, and the date and time of your visits.</li>
<li><strong>Device Information:</strong> We collect information about the device you use to access the Service, including device type, operating system, browser type, IP address, and unique device identifiers.</li>
<li><strong>Cookies and Similar Technologies:</strong> We use cookies, web beacons, and similar tracking technologies to collect information and improve the Service. See Section 9 for more details.</li>
<li><strong>Payment Information:</strong> If you make a purchase, payment details are collected and processed by our third-party payment processor. We do not store your full credit card number.</li>
</ul>

<h3>3. How We Collect Information</h3>
<p>We collect information through:</p>
<ul>
<li><strong>Direct Input:</strong> Information you provide when creating an account, updating your profile, contacting support, or submitting forms.</li>
<li><strong>Automatic Collection:</strong> Data collected automatically through cookies, log files, and analytics tools when you use the Service.</li>
<li><strong>Third Parties:</strong> Information from authentication providers (if you sign in via a third-party service), payment processors, and analytics services.</li>
</ul>

<h3>4. Legal Basis for Processing (GDPR)</h3>
<p>If you are located in the European Economic Area (EEA), United Kingdom, or Switzerland, we process your personal data based on the following legal grounds:</p>
<ul>
<li><strong>Contract Performance:</strong> Processing necessary to provide the Service and fulfill our contractual obligations to you.</li>
<li><strong>Legitimate Interests:</strong> Processing necessary for our legitimate business interests, such as improving the Service, preventing fraud, and ensuring security.</li>
<li><strong>Consent:</strong> Where you have given us explicit consent to process your data for specific purposes. You may withdraw consent at any time.</li>
<li><strong>Legal Obligation:</strong> Processing necessary to comply with applicable laws and regulations.</li>
</ul>

<h3>5. How We Use Your Information</h3>
<p>We use the information we collect for the following purposes:</p>
<ul>
<li>To provide, operate, and maintain the Service</li>
<li>To create and manage your account and authenticate your identity</li>
<li>To process transactions and send related information</li>
<li>To communicate with you, including responding to support requests</li>
<li>To analyze usage patterns and improve the Service</li>
<li>To detect, prevent, and address technical issues, fraud, and security threats</li>
</ul>

<h3>6. Information Sharing and Disclosure</h3>
<p>We do not sell your personal information. We may share your information only in the following circumstances:</p>
<ul>
<li><strong>Service Providers:</strong> Trusted third-party vendors who perform services on our behalf (e.g., hosting, analytics, payment processing). These providers are contractually obligated to protect your data.</li>
<li><strong>Legal Requirements:</strong> We may disclose your information if required by law or in response to valid legal process.</li>
<li><strong>Business Transfers:</strong> In connection with a merger, acquisition, or sale of assets, your information may be transferred to the acquiring entity.</li>
<li><strong>With Your Consent:</strong> We may share your information for any other purpose with your explicit consent.</li>
</ul>

<h3>7. Data Retention</h3>
<p>We retain your personal information for as long as your account is active or as needed to provide the Service. After account deletion, we may retain certain data for a limited period to comply with legal obligations. You may request deletion of your data at any time (see Section 8).</p>

<h3>8. Your Rights</h3>
<p>Depending on your location, you may have the following rights regarding your personal data:</p>
<ul>
<li><strong>Right of Access:</strong> Request a copy of the personal data we hold about you.</li>
<li><strong>Right to Rectification:</strong> Request correction of inaccurate or incomplete personal data.</li>
<li><strong>Right to Erasure:</strong> Request deletion of your personal data ("right to be forgotten").</li>
<li><strong>Right to Data Portability:</strong> Request a copy of your data in a structured, machine-readable format.</li>
<li><strong>Right to Restrict Processing:</strong> Request that we limit the processing of your personal data.</li>
<li><strong>Right to Object:</strong> Object to the processing of your personal data based on our legitimate interests.</li>
<li><strong>Right to Withdraw Consent:</strong> Withdraw your consent at any time where processing is based on consent.</li>
</ul>
<p>To exercise any of these rights, please contact us at [Contact Email]. We will respond within 30 days.</p>

<h3>9. Cookies and Tracking Technologies</h3>
<p>We use cookies and similar technologies to enhance your experience:</p>
<ul>
<li><strong>Essential Cookies:</strong> Required for the Service to function (e.g., authentication, session management). These cannot be disabled.</li>
<li><strong>Analytics Cookies:</strong> Help us understand how users interact with the Service.</li>
<li><strong>Preference Cookies:</strong> Remember your settings and preferences.</li>
</ul>
<p>You can manage cookie preferences through your browser settings. Disabling certain cookies may affect Service functionality.</p>

<h3>10. Security</h3>
<p>We implement appropriate technical and organizational measures to protect your personal information against unauthorized access, alteration, disclosure, or destruction. However, no method of transmission over the Internet is 100% secure.</p>

<h3>11. Children's Privacy</h3>
<p>The Service is not directed to children under the age of 13 (or 16 in the EEA). We do not knowingly collect personal information from children. If you believe a child has provided us with personal data, please contact us at [Contact Email].</p>

<h3>12. International Data Transfers</h3>
<p>Your information may be transferred to and processed in countries other than your country of residence. When we transfer data outside the EEA, UK, or Switzerland, we ensure appropriate safeguards are in place, such as Standard Contractual Clauses approved by the European Commission.</p>

<h3>13. Changes to This Policy</h3>
<p>We may update this Privacy Policy from time to time. When we make changes, we will update the "Last updated" date at the top of this page. For material changes, we will notify you through the Service or by email.</p>

<h3>14. Contact Us</h3>
<p>If you have any questions about this Privacy Policy or wish to exercise your data rights, please contact us at:</p>
<ul>
<li><strong>Email:</strong> [Contact Email]</li>
<li><strong>Website:</strong> [Website URL]</li>
<li><strong>Company:</strong> [Company Name]</li>
</ul>$privacy$,
    true,
    now(),
    '00000000-0000-0000-0000-000000000010',
    '00000000-0000-0000-0000-000000000010'
  )
ON CONFLICT (slug) DO UPDATE SET
  is_published  = EXCLUDED.is_published,
  published_at  = COALESCE(legal_pages.published_at, EXCLUDED.published_at);
