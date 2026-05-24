-- ============================================================================
-- Harden SECURITY DEFINER functions: SET search_path = ''
-- ============================================================================
--
-- Context
-- -------
-- Pre-flight audit (docs/qa/phase-1-definer-audit-2026-05-23.md) verified all
-- 44 SECURITY DEFINER functions that previously had
--   SET search_path TO 'pg_temp', 'pg_catalog', 'public'
-- already schema-qualify every table and function reference in their bodies
-- (public.*, auth.*, pg_catalog.*). Upgrading to search_path = '' removes
-- the residual pg_temp attack surface without breaking runtime resolution.
--
-- Strategy
-- --------
-- Use ALTER FUNCTION ... SET search_path = '' (one statement per function).
-- This changes only the function-local config; the body is untouched. This
-- is safer than CREATE OR REPLACE (no copy-paste risk on 8000+ LOC of bodies).
--
-- 6 functions already had search_path = '' and are skipped:
--   broadcast_admin_users_change, broadcast_app_settings_change,
--   broadcast_audit_log_insert, broadcast_legal_pages_change,
--   broadcast_profile_change, protect_profile_fields
--
-- Verification
-- ------------
-- Post-migration smoke: signup creates profile row via auto_create_profile
-- trigger (which calls log_event). Both functions are in this hardening set;
-- if either breaks, signup fails fast.
-- ============================================================================

-- Admin user management
ALTER FUNCTION public.admin_update_user_profile(uuid, text, text, text, boolean) SET search_path = '';
ALTER FUNCTION public.deactivate_user(uuid) SET search_path = '';
ALTER FUNCTION public.reactivate_user(uuid) SET search_path = '';
ALTER FUNCTION public.update_member_role(uuid, text, uuid) SET search_path = '';
ALTER FUNCTION public.update_user_app_role(uuid, text) SET search_path = '';

-- Auth / role helpers
ALTER FUNCTION public.assert_internal_role(boolean) SET search_path = '';
ALTER FUNCTION public.is_admin() SET search_path = '';
ALTER FUNCTION public.is_last_active_admin(uuid) SET search_path = '';
ALTER FUNCTION public.is_org_admin(uuid) SET search_path = '';
ALTER FUNCTION public.get_my_organization_id() SET search_path = '';
ALTER FUNCTION public.get_security_definer_grants() SET search_path = '';

-- Profile lifecycle
ALTER FUNCTION public.auto_create_profile() SET search_path = '';
ALTER FUNCTION public.update_my_organization_name(text) SET search_path = '';
ALTER FUNCTION public.update_my_profile(text, text, text, text, text, boolean, boolean, boolean, boolean) SET search_path = '';

-- Notifications
ALTER FUNCTION public.bulk_insert_notifications(jsonb) SET search_path = '';
ALTER FUNCTION public.create_notification(uuid, text, text, text, jsonb, uuid) SET search_path = '';
ALTER FUNCTION public.get_my_notifications(integer, integer) SET search_path = '';
ALTER FUNCTION public.get_unread_notification_count() SET search_path = '';
ALTER FUNCTION public.mark_all_notifications_read() SET search_path = '';
ALTER FUNCTION public.mark_notification_read(bigint) SET search_path = '';
ALTER FUNCTION public.get_notification_flag(text) SET search_path = '';
ALTER FUNCTION public.get_notification_flags() SET search_path = '';
ALTER FUNCTION public.update_notification_flag(text, boolean) SET search_path = '';

-- Push tokens
ALTER FUNCTION public.delete_stale_push_tokens(jsonb) SET search_path = '';
ALTER FUNCTION public.get_push_tokens_for_users(uuid[]) SET search_path = '';
ALTER FUNCTION public.register_push_token(text, text, text) SET search_path = '';

-- User files / storage
ALTER FUNCTION public.confirm_user_file(uuid, text, uuid) SET search_path = '';
ALTER FUNCTION public.create_user_file(text, text, text, bigint, text, text) SET search_path = '';
ALTER FUNCTION public.soft_delete_user_file(uuid) SET search_path = '';

-- Consent
ALTER FUNCTION public.check_user_consent(text, text) SET search_path = '';
ALTER FUNCTION public.record_consent(text, text, inet, text) SET search_path = '';

-- Admin queries
ALTER FUNCTION public.get_admin_audit_logs(text, integer, text, uuid, text, text, timestamptz, timestamptz) SET search_path = '';
ALTER FUNCTION public.get_admin_users(integer, integer, text, text, text, text, text) SET search_path = '';
ALTER FUNCTION public.get_organization_members(uuid, integer, integer, text) SET search_path = '';

-- App settings
ALTER FUNCTION public.get_alert_email() SET search_path = '';
ALTER FUNCTION public.upsert_app_setting(text, jsonb, text, text, boolean) SET search_path = '';

-- Legal pages
ALTER FUNCTION public.get_all_legal_pages() SET search_path = '';
ALTER FUNCTION public.upsert_legal_page(text, text, text, boolean, timestamptz, uuid) SET search_path = '';

-- Logging
ALTER FUNCTION public.log_analytics_event(uuid, text, jsonb, text) SET search_path = '';
ALTER FUNCTION public.log_audit_event(uuid, text, text, text, jsonb, jsonb, text) SET search_path = '';
ALTER FUNCTION public.log_email(text, text, text, text, text, text, jsonb) SET search_path = '';
ALTER FUNCTION public.log_event(text, text, text, jsonb) SET search_path = '';
ALTER FUNCTION public.log_integration_event(text, text, integer, text, text, integer) SET search_path = '';

-- User activity
ALTER FUNCTION public.touch_user_activity() SET search_path = '';

-- ============================================================================
-- Post-apply verification (manual)
-- ----------------------------------------------------------------------------
-- SELECT n.nspname, p.proname, p.proconfig
-- FROM pg_proc p
-- JOIN pg_namespace n ON n.oid = p.pronamespace
-- WHERE n.nspname = 'public'
--   AND p.prosecdef = true
-- ORDER BY p.proname;
--
-- Every row should have proconfig containing 'search_path=' (empty value)
-- or 'search_path=""'.
-- ============================================================================
