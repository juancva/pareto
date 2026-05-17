-- Narrow the "Profile topic owner only" policy on realtime.messages to ONLY
-- govern profile topics. Closes a regression-residual P1 caught in the
-- 2026-05-16 re-audit.
--
-- Original P1 (now reopened): the policy created in 20260514040329 used
--   USING ( (realtime.topic() NOT LIKE 'user:%:profile')
--           OR (realtime.topic() = 'user:' || auth.uid()::text || ':profile') )
-- The first OR branch returns TRUE for any topic that is NOT a profile topic.
-- Postgres OR-combines SELECT policies, so for the four admin topics added in
-- 20260515225949 (admin-users-updates, app-settings-updates,
-- admin-audit-logs-updates, legal-pages-updates) the profile policy says
-- "I let everyone through" and the admin policy's is_admin() filter is
-- bypassed. Any authenticated user could subscribe to admin broadcasts.
--
-- Fix: scope the profile policy to ONLY profile topics. Any topic not matched
-- by any policy is denied by default (RLS deny-by-default on realtime.messages).
-- The "Admin realtime topics" policy becomes the sole authority for admin
-- topics, and is_admin() actually gates access.

BEGIN;

DROP POLICY IF EXISTS "Profile topic owner only" ON realtime.messages;

CREATE POLICY "Profile topic owner only"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  realtime.topic() LIKE 'user:%:profile'
  AND realtime.topic() = 'user:' || auth.uid()::text || ':profile'
);

-- Also alphabetize the Admin realtime topics policy's IN-list while we are
-- recreating policies. Cosmetic ordering nit caught in code review; alphabet
-- ordering makes future audits faster.
DROP POLICY IF EXISTS "Admin realtime topics" ON realtime.messages;

CREATE POLICY "Admin realtime topics"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  realtime.topic() IN (
    'admin-audit-logs-updates',
    'admin-users-updates',
    'app-settings-updates',
    'legal-pages-updates'
  )
  AND public.is_admin()
);

COMMIT;
