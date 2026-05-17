-- Harden the four admin-scoped realtime broadcast topics so they require a
-- SELECT policy gate on realtime.messages, not just authentication.
--
-- Addresses security-findings P1 (2026-05-15):
--   realtime:squashed_baseline.sql:admin-users-updates broadcast_no_acl
--   realtime:squashed_baseline.sql:admin-audit-logs-updates broadcast_no_acl
--
-- And sibling drift per agent-os/standards/supabase/realtime-broadcast-hardening.md
-- on the two remaining public broadcasts that share the same admin-consumer shape:
--   - app-settings-updates (consumer: admin notification flags toggle UI)
--   - legal-pages-updates  (consumer: admin legal pages tab)
--
-- All four consumers are wired through packages/hooks/src/use-realtime-channel.ts,
-- which was updated in the same change to subscribe with private=true.
--
-- Why a single policy with a topic IN-list instead of four policies:
-- Postgres ORs SELECT policies. Four narrow policies would each grant their
-- topic independently to admins; equivalent result, more boilerplate, more
-- chances of drift. One policy that names the four admin topics + is_admin()
-- is easier to audit and matches the policy-economy standard.

BEGIN;

-- ============================================================================
-- 1) Switch all four broadcast functions to private=true
-- ============================================================================

CREATE OR REPLACE FUNCTION public.broadcast_admin_users_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object(
      'event', 'user_updated',
      'updated_at', NOW()
    ),
    'user_updated',
    'admin-users-updates',
    true
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;

COMMENT ON FUNCTION public.broadcast_admin_users_change() IS
  'Broadcasts a private Realtime event on admin-relevant profiles changes. Consumer: useAdminUsers via use-realtime-channel.ts. Topic ACL: realtime.messages SELECT policy "Admin realtime topics".';

CREATE OR REPLACE FUNCTION public.broadcast_app_settings_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object(
      'event', 'settings_changed',
      'key', NEW.key,
      'updated_at', NEW.updated_at
    ),
    'settings_changed',
    'app-settings-updates',
    true
  );
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.broadcast_app_settings_change() IS
  'Broadcasts a private Realtime event on app_settings UPDATE. Consumer: useNotificationFlags via use-realtime-channel.ts. Topic ACL: realtime.messages SELECT policy "Admin realtime topics".';

CREATE OR REPLACE FUNCTION public.broadcast_audit_log_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object(
      'event', 'audit_log_created',
      'id', NEW.id,
      'updated_at', NOW()
    ),
    'audit_log_created',
    'admin-audit-logs-updates',
    true
  );
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.broadcast_audit_log_insert() IS
  'Broadcasts a private Realtime event on audit_logs INSERT. Consumer: useAdminAuditLogs via use-realtime-channel.ts. Topic ACL: realtime.messages SELECT policy "Admin realtime topics".';

CREATE OR REPLACE FUNCTION public.broadcast_legal_pages_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object(
      'event', 'legal_page_changed',
      'updated_at', NOW()
    ),
    'legal_page_changed',
    'legal-pages-updates',
    true
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;

COMMENT ON FUNCTION public.broadcast_legal_pages_change() IS
  'Broadcasts a private Realtime event on legal_pages changes. Consumer: useLegalPages via use-realtime-channel.ts (admin settings tab only; public legal pages SSR-render the row, no realtime). Topic ACL: realtime.messages SELECT policy "Admin realtime topics".';

-- ============================================================================
-- 2) RLS policy on realtime.messages for the four admin topics
-- ============================================================================

DROP POLICY IF EXISTS "Admin realtime topics" ON realtime.messages;

CREATE POLICY "Admin realtime topics"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  realtime.topic() IN (
    'admin-users-updates',
    'app-settings-updates',
    'admin-audit-logs-updates',
    'legal-pages-updates'
  )
  AND public.is_admin()
);

COMMIT;
