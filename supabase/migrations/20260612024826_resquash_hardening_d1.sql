-- Anon EXECUTE grant least-privilege (post-squash, pg_dump default-privileges cleanup)
--
-- WHY THIS FILE EXISTS (read before deleting or "cleaning up"):
-- The squashed baseline (20260524035451_squashed_baseline.sql) is a `pg_dump`
-- snapshot. After the prior hardening migration (20260531011802) locked the 8
-- logging/notification fns + upsert_legal_page, ~48 public functions remained
-- EXECUTE-able by `anon` and `authenticated`. This migration closes that gap.
--
-- THE ACTUAL MECHANISM (not the handoff's "GRANT TO anon" hypothesis):
-- In Postgres every function is EXECUTE-able by PUBLIC by default. A function only
-- loses that if its creation migration runs `REVOKE EXECUTE ... FROM PUBLIC`. The
-- logging fns did (their ACLs are explicit-role-only, so the 20260531011802
-- `REVOKE FROM anon, authenticated` fully locked them). Most other functions never
-- revoked PUBLIC, so their ACL carries `=X/...` (PUBLIC has EXECUTE) and anon +
-- authenticated reach them THROUGH PUBLIC. A bare `REVOKE FROM anon, authenticated`
-- is a no-op there: it removes a non-existent explicit grant and leaves PUBLIC.
-- Therefore the correct lock is `REVOKE EXECUTE ... FROM PUBLIC` (plus anon /
-- authenticated for the explicit-grant cases, idempotently).
--
-- service_role is SAFE: verified 2026-05-31 that every function below carries an
-- EXPLICIT `service_role=X` grant, so revoking PUBLIC never strands the edge
-- functions / RPC callers that use the service-role client.
--
-- NOT a live vulnerability: every function re-checks identity internally
-- (auth.uid(), is_admin(), assert_internal_role(), org gates). An anon caller has
-- no auth.uid() and raises before doing work. This is least-privilege hygiene that
-- restores the single-trusted-caller model forks inherit.
--
-- METHOD (per-function caller analysis, 2026-05-31): classified against THREE
-- evidence sources -- (1) DB-side: trigger return type, RLS policy refs + roles,
-- CHECK constraints, column defaults, index expressions, in-body calls; (2) every
-- `.rpc()` call site in apps/, packages/, supabase/functions/ with its CLIENT type
-- (service_role vs authenticated/forwarded-JWT vs anon); (3) function-body role gates.
--
-- KEY EMPIRICAL FINDING (drove the immutable_unaccent KEEP below): index-expression
-- evaluation DOES check EXECUTE at DML time -- revoking EXECUTE on a function used in
-- a functional index throws "permission denied for function" on the next INSERT/UPDATE
-- by that role. (Triggers do NOT have this property; RLS and index/CHECK expressions
-- DO.) Verified in a rolled-back transaction on 2026-05-31.
--
-- Forward-only and idempotent. No logic changes, no DROP. Re-running is safe (REVOKE
-- of an absent privilege is a no-op; GRANT is idempotent). Full signatures are
-- required for Postgres overload resolution.

-- ============================================================================
-- Section D1: lock to service_role (REVOKE FROM PUBLIC, anon, authenticated).
-- ============================================================================
-- NOT part of the end-user RPC surface. service_role keeps its explicit grant.
--   * Trigger functions: invoked by the trigger mechanism; the firing role never
--     needs EXECUTE (unlike RLS/index expressions), so removing all role access is safe.
--   * Internal helpers: called only INSIDE SECURITY DEFINER functions (body runs as
--     the definer), and absent from every RLS policy / CHECK / index expression (verified).
--   * Service-role-only RPCs: bodies gated by assert_internal_role() or self-documented
--     "service_role only via GRANTs"; the sole callers use the service-role client.
--     cleanup_orphan_user_files and get_alert_email have NO internal gate -- the grant
--     was the only thing between an end user and a maintenance/secret-read op.

-- D1a. Trigger functions (return type trigger).
REVOKE EXECUTE ON FUNCTION public.auto_create_profile() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.broadcast_admin_users_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.broadcast_app_settings_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.broadcast_audit_log_insert() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.broadcast_legal_pages_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.broadcast_profile_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_append_only() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.protect_profile_fields() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_audit_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;

-- D1b. Internal helpers (called only inside SECURITY DEFINER fns; not in RLS/CHECK/index).
REVOKE EXECUTE ON FUNCTION public.assert_internal_role(p_allow_direct boolean) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_last_active_admin(p_user_id uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_valid_entity_type(p_value text) FROM PUBLIC, anon, authenticated;

-- D1c. Service-role-only / internal-gated RPCs (zero authenticated/anon callers).
REVOKE EXECUTE ON FUNCTION public.has_welcome_email(p_user_id uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_security_definer_grants() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_email_event(p_svix_id text, p_email_id text, p_event_type text, p_occurred_at timestamp with time zone, p_payload jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_orphan_user_files() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_alert_email() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_email_delivery_status(p_email_id text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_notification_flag(p_key text) FROM PUBLIC, anon, authenticated;

-- NOTE on hypopg / index_advisor (deliberately NOT revoked here -- do not re-add):
-- These dev index-tuning extension functions are also anon/authenticated-executable
-- (via a PUBLIC grant), BUT they are owned by `supabase_admin` and the PUBLIC grant
-- was issued BY supabase_admin. The migration role is `postgres`, which is NOT a
-- superuser on Supabase and CANNOT revoke another role's grant (verified 2026-05-31:
-- plain REVOKE warns "no privileges could be revoked"; `SET ROLE supabase_admin`
-- raises "permission denied to set role"). They are vendor-managed extension objects,
-- not part of the pg_dump regression of THIS project's own functions, so locking them
-- is both impossible from a migration and out of scope. Left as-is intentionally.

-- ============================================================================
-- Section D2: drop anon, KEEP authenticated.
-- ============================================================================
-- These ARE the authenticated user/admin RPC surface, OR are evaluated by the
-- `authenticated` role inside an RLS policy. Because access today flows through the
-- PUBLIC grant, removing anon REQUIRES revoking PUBLIC, which would also drop
-- authenticated -- so each REVOKE is paired with an explicit GRANT TO authenticated
-- that re-establishes (and pins) the intended access. anon is never a legitimate
-- caller: all call sites use an authenticated client, and NO anon/public-scoped RLS
-- policy references these functions (verified: the 15 policies touching is_admin /
-- is_org_admin / get_my_organization_id are all {authenticated}).

-- D2a. RLS-referenced helpers. Revoking authenticated would throw "permission denied
-- for function" when an authenticated user queries the tables whose policies call these.
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.is_org_admin(p_org_id uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_admin(p_org_id uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_my_organization_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_organization_id() TO authenticated;

-- D2b. Admin RPCs called from authenticated client hooks / server actions.
REVOKE EXECUTE ON FUNCTION public.admin_update_user_profile(p_user_id uuid, p_first_name text, p_last_name text, p_avatar_url text, p_clear_avatar boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_user_profile(p_user_id uuid, p_first_name text, p_last_name text, p_avatar_url text, p_clear_avatar boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.deactivate_user(p_user_id uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.deactivate_user(p_user_id uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.reactivate_user(p_user_id uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reactivate_user(p_user_id uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.upsert_app_setting(p_key text, p_value jsonb, p_description text, p_value_type text, p_is_public boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_app_setting(p_key text, p_value jsonb, p_description text, p_value_type text, p_is_public boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.update_notification_flag(p_key text, p_value boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_notification_flag(p_key text, p_value boolean) TO authenticated;

-- D2c. Admin read RPCs called from authenticated packages/hooks query factories.
REVOKE EXECUTE ON FUNCTION public.get_admin_users(p_page integer, p_page_size integer, p_search text, p_role text, p_status text, p_sort_by text, p_sort_dir text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_users(p_page integer, p_page_size integer, p_search text, p_role text, p_status text, p_sort_by text, p_sort_dir text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_admin_audit_logs(p_cursor text, p_page_size integer, p_search text, p_user_id uuid, p_action text, p_entity_type text, p_date_from timestamp with time zone, p_date_to timestamp with time zone) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_logs(p_cursor text, p_page_size integer, p_search text, p_user_id uuid, p_action text, p_entity_type text, p_date_from timestamp with time zone, p_date_to timestamp with time zone) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_app_settings() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_app_settings() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_organization_members(p_org_id uuid, p_page integer, p_page_size integer, p_search text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_organization_members(p_org_id uuid, p_page integer, p_page_size integer, p_search text) TO authenticated;

-- D2d. Authenticated user (self-service) RPCs.
REVOKE EXECUTE ON FUNCTION public.get_my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.update_my_profile(p_first_name text, p_last_name text, p_avatar_url text, p_timezone text, p_theme_preference text, p_clear_first_name boolean, p_clear_last_name boolean, p_clear_avatar_url boolean, p_clear_timezone boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_profile(p_first_name text, p_last_name text, p_avatar_url text, p_timezone text, p_theme_preference text, p_clear_first_name boolean, p_clear_last_name boolean, p_clear_avatar_url boolean, p_clear_timezone boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.update_my_organization_name(p_name text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_organization_name(p_name text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_user_activity() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.touch_user_activity() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.record_consent(p_document_type text, p_document_version text, p_ip_address inet, p_user_agent text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_consent(p_document_type text, p_document_version text, p_ip_address inet, p_user_agent text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.check_user_consent(p_document_type text, p_document_version text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_user_consent(p_document_type text, p_document_version text) TO authenticated;

-- D2e. Notification self-service RPCs (authenticated packages/hooks callers).
REVOKE EXECUTE ON FUNCTION public.get_notification_flags() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_notification_flags() TO authenticated;

-- D2f. Storage RPCs called from edge functions using the FORWARDED user JWT
-- (createAuthClient(authHeader) -> authenticated role, NOT service_role).
REVOKE EXECUTE ON FUNCTION public.create_user_file(p_bucket text, p_storage_path text, p_file_name text, p_file_size bigint, p_mime_type text, p_entity_type text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_user_file(p_bucket text, p_storage_path text, p_file_name text, p_file_size bigint, p_mime_type text, p_entity_type text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.confirm_user_file(p_file_id uuid, p_entity_type text, p_entity_id uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_user_file(p_file_id uuid, p_entity_type text, p_entity_id uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.soft_delete_user_file(p_file_id uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.soft_delete_user_file(p_file_id uuid) TO authenticated;

-- ============================================================================
-- Section KEEP: functions deliberately LEFT untouched (do NOT add REVOKEs).
-- ============================================================================
-- E. Legitimately public (anon reads pre-auth; revoking breaks the public site):
--      get_public_app_settings()  -- login page reads branding before auth
--      get_legal_page(p_slug text), get_all_legal_pages()  -- public legal pages
--    These reach anon + authenticated via the PUBLIC grant, which is correct for a
--    genuinely public read; tightening to explicit anon+authenticated would be churn
--    with no security benefit.
-- immutable_unaccent(text): used in 3 functional GIN indexes on public.profiles
--    (email/first_name/last_name trigram). authenticated WRITES profiles, and
--    index-expression evaluation checks EXECUTE at DML time (proven empirically), so
--    authenticated MUST keep it (held via PUBLIC). Dropping anon yields zero security
--    benefit (pure accent-folding, leaks nothing) against nonzero breakage risk, so it
--    is left fully granted. CONSTRAINT: keep this function IMMUTABLE + harmless.

-- ============================================================================
-- D1 follow-up: retention purge fns (ADR-0122, created in 20260531232036).
-- SECURITY DEFINER + service_role-only. pg_dump re-grants EXECUTE to PUBLIC on
-- squash; lock them back to service_role. Probe Class D1 asserts these.
-- ============================================================================
REVOKE ALL ON FUNCTION public.purge_system_logs()      FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_system_logs()      TO service_role;
REVOKE ALL ON FUNCTION public.purge_integration_logs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_integration_logs() TO service_role;
REVOKE ALL ON FUNCTION public.purge_analytics_events() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_analytics_events() TO service_role;
REVOKE ALL ON FUNCTION public.purge_email_logs()       FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_email_logs()       TO service_role;
REVOKE ALL ON FUNCTION public.purge_email_events()     FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_email_events()     TO service_role;
