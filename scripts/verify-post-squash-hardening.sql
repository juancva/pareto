-- Post-Squash Hardening Verification Probe
--
-- Asserts the three security primitives that `supabase db dump` (pg_dump) drops
-- on every squash (ADR-0096 / docs/standards/database.md).
-- Run AFTER `supabase db reset` (it is wired into scripts/squash-to-main.sh Step 2).
-- Each assertion RAISEs EXCEPTION on regression, so psql exits non-zero and the
-- squash stops before a regressed baseline can be committed.
--
-- This is the automated guard that prevents a THIRD recurrence (the grant + ACL
-- regression already shipped on the 2026-05-19 and 2026-05-24 squashes). If you
-- add a new internal SECURITY DEFINER function or a new broadcast topic, extend
-- the relevant array below.
--
-- Run manually (the local DB container is supabase_db_<project_id>; in this
-- template project_id is "pareto", forks change it in supabase/config.toml):
--   docker exec -i supabase_db_pareto psql -U postgres -d postgres \
--     < scripts/verify-post-squash-hardening.sql

\set ON_ERROR_STOP on

DO $$
DECLARE
  -- Class A: internal SECURITY DEFINER functions that must NOT be EXECUTE-able
  -- by anon or authenticated (callers all use service_role).
  fn_signatures text[] := ARRAY[
    'public.log_audit_event(uuid, text, text, text, jsonb, jsonb, text)',
    'public.log_email(text, text, text, text, text, text, jsonb, uuid)',
    'public.log_event(text, text, text, jsonb)',
    'public.log_integration_event(text, text, integer, text, text, integer)',
    'public.log_analytics_event(uuid, text, jsonb, text)',
    'public.upsert_legal_page(text, text, text, boolean, timestamp with time zone, uuid)'
  ];
  -- Class D1: anon-grant least privilege -- functions that must NOT be EXECUTE-able
  -- by anon OR authenticated (triggers, internal helpers, service-role-only).
  -- Migration 20260531032538_anon_grant_least_privilege. hypopg_*/index_advisor are
  -- intentionally NOT listed: they are supabase_admin-owned extension functions whose
  -- PUBLIC grant the migration role (postgres) cannot revoke, and they are vendor-managed,
  -- not part of this project's pg_dump regression (see the migration's NOTE).
  d1_no_anon_no_auth text[] := ARRAY[
    'public.auto_create_profile()',
    'public.broadcast_admin_users_change()',
    'public.broadcast_app_settings_change()',
    'public.broadcast_audit_log_insert()',
    'public.broadcast_legal_pages_change()',
    'public.broadcast_profile_change()',
    'public.enforce_append_only()',
    'public.protect_profile_fields()',
    'public.set_audit_user()',
    'public.set_updated_at()',
    'public.assert_internal_role(boolean)',
    'public.is_last_active_admin(uuid)',
    'public.is_valid_entity_type(text)',
    'public.has_welcome_email(uuid)',
    'public.get_security_definer_grants()',
    'public.record_email_event(text, text, text, timestamp with time zone, jsonb)',
    'public.cleanup_orphan_user_files()',
    'public.get_alert_email()',
    'public.bulk_insert_notifications(jsonb)',
    'public.get_email_delivery_status(text)',
    'public.get_notification_flag(text)',
    -- Phase 2 (ADR-0122): retention purge fns are SECURITY DEFINER + service_role-only.
    -- A future pg_dump squash re-grants them to anon/authenticated; this guard catches it.
    'public.purge_system_logs()',
    'public.purge_integration_logs()',
    'public.purge_analytics_events()',
    'public.purge_email_logs()',
    'public.purge_email_events()'
  ];
  -- Class D2: functions that must NOT be EXECUTE-able by anon, but MUST stay
  -- EXECUTE-able by authenticated (RLS-referenced helpers + authenticated RPC surface).
  d2_no_anon_keep_auth text[] := ARRAY[
    'public.is_admin()',
    'public.is_org_admin(uuid)',
    'public.get_my_organization_id()',
    'public.admin_update_user_profile(uuid, text, text, text, boolean)',
    'public.update_user_app_role(uuid, text)',
    'public.update_member_role(uuid, text, uuid)',
    'public.deactivate_user(uuid)',
    'public.reactivate_user(uuid)',
    'public.upsert_app_setting(text, jsonb, text, text, boolean)',
    'public.update_notification_flag(text, boolean)',
    'public.get_admin_users(integer, integer, text, text, text, text, text)',
    'public.get_admin_audit_logs(text, integer, text, uuid, text, text, timestamp with time zone, timestamp with time zone)',
    'public.get_app_settings()',
    'public.get_organization_members(uuid, integer, integer, text)',
    'public.get_my_profile()',
    'public.update_my_profile(text, text, text, text, text, boolean, boolean, boolean, boolean)',
    'public.update_my_organization_name(text)',
    'public.touch_user_activity()',
    'public.log_storage_integration(text, boolean, integer, integer)',
    'public.record_consent(text, text, inet, text)',
    'public.check_user_consent(text, text)',
    'public.get_notification_flags()',
    'public.create_user_file(text, text, text, bigint, text, text)',
    'public.confirm_user_file(uuid, text, uuid)',
    'public.soft_delete_user_file(uuid)'
  ];
  -- Class E: functions that MUST stay EXECUTE-able by anon (public site + index expr).
  -- Asserting the positive guards against an over-zealous future revoke that would
  -- silently break the login page, public legal pages, or profile-table writes.
  e_keep_anon text[] := ARRAY[
    'public.get_public_app_settings()',
    'public.get_legal_page(text)',
    'public.get_all_legal_pages()',
    'public.immutable_unaccent(text)'
  ];
  -- Class F: append-only / log tables that must NOT be write-able by anon OR
  -- authenticated. pg_dump emits GRANT ALL (including TRUNCATE, which is gated by
  -- neither RLS nor the enforce_append_only trigger) to anon/authenticated on every
  -- squash, so this asserts the revoke survives. SELECT is intentionally NOT checked
  -- (RLS gates reads); service_role is intentionally NOT checked (the app writes
  -- through SECURITY DEFINER RPCs that run as owner). Migration
  -- 20260531213337_logging_audit_hardening. If a fork adds another append-only table,
  -- add it here AND to that migration's array.
  f_no_anon_no_auth_write_tables text[] := ARRAY[
    'public.audit_logs',
    'public.email_logs',
    'public.system_logs',
    'public.integration_logs',
    'public.analytics_events',
    'public.email_events',
    'public.user_consents'
  ];
  sig text;
  tbl text;
  write_priv text;
  realtime_policy_count int;
  storage_public_count int;
BEGIN
  -- ----- Class A: function grants -----
  FOREACH sig IN ARRAY fn_signatures LOOP
    IF has_function_privilege('authenticated', sig, 'EXECUTE')
       OR has_function_privilege('anon', sig, 'EXECUTE') THEN
      RAISE EXCEPTION
        'POST-SQUASH HARDENING REGRESSED (Class A): % is EXECUTE-able by anon/authenticated. Re-apply the post_squash_security_hardening migration.', sig;
    END IF;
  END LOOP;

  -- ----- Class B: realtime.messages topic ACL policies -----
  -- Assert the five NAMED policies exist (not just a count >= 5): a future
  -- squash could drop "Admin realtime topics" yet leave five unrelated policies
  -- and pass a bare count. Mirrors the by-name check used for Class C.
  -- "App settings topic anon" comes from 20260609120000_magic_link_login_toggle
  -- (login page subscribes as anon); "Legal pages topic public" from
  -- 20260610045429_legal_pages_realtime_anon (/legal/* Live Refresh); the other
  -- three from the post-squash hardening migration. All five must survive a squash.
  SELECT count(*) INTO realtime_policy_count
  FROM pg_policies
  WHERE schemaname = 'realtime' AND tablename = 'messages'
    AND policyname IN (
      'Admin realtime topics',
      'App settings topic all authenticated',
      'App settings topic anon',
      'Legal pages topic public',
      'Profile topic owner only'
    );
  IF realtime_policy_count < 5 THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class B): realtime.messages is missing one of the 5 named topic policies (Admin realtime topics, App settings topic all authenticated, App settings topic anon, Legal pages topic public, Profile topic owner only); found % of 5. Private broadcasts are silently dropped.', realtime_policy_count;
  END IF;

  -- ----- Class C: avatar storage policies must be role-scoped, not {public} -----
  SELECT count(*) INTO storage_public_count
  FROM pg_policies
  WHERE schemaname = 'storage' AND tablename = 'objects'
    AND policyname IN ('User can upload own avatar', 'User can update own avatar', 'User can delete own avatar')
    AND roles = '{public}';
  IF storage_public_count > 0 THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class C): % avatar storage policies regressed to {public} role instead of {authenticated}.', storage_public_count;
  END IF;

  -- ----- Class D1: anon-grant least privilege (no anon, no authenticated) -----
  FOREACH sig IN ARRAY d1_no_anon_no_auth LOOP
    IF has_function_privilege('authenticated', sig, 'EXECUTE')
       OR has_function_privilege('anon', sig, 'EXECUTE') THEN
      RAISE EXCEPTION
        'ANON-GRANT LEAST PRIVILEGE REGRESSED (Class D1): % is EXECUTE-able by anon/authenticated. Re-apply 20260531032538_anon_grant_least_privilege.', sig;
    END IF;
  END LOOP;

  -- ----- Class D2: drop anon, keep authenticated -----
  -- Two-sided: anon must be gone (the pg_dump bug) AND authenticated must remain
  -- (RLS evaluation + the authenticated RPC surface depend on it).
  FOREACH sig IN ARRAY d2_no_anon_keep_auth LOOP
    IF has_function_privilege('anon', sig, 'EXECUTE') THEN
      RAISE EXCEPTION
        'ANON-GRANT LEAST PRIVILEGE REGRESSED (Class D2): % is still EXECUTE-able by anon. Re-apply 20260531032538_anon_grant_least_privilege.', sig;
    END IF;
    IF NOT has_function_privilege('authenticated', sig, 'EXECUTE') THEN
      RAISE EXCEPTION
        'OVER-REVOKE (Class D2): % lost its authenticated EXECUTE grant. This breaks RLS evaluation or the authenticated RPC surface. Restore GRANT EXECUTE ... TO authenticated.', sig;
    END IF;
  END LOOP;

  -- ----- Class E: must stay anon-callable (public site + index expression) -----
  FOREACH sig IN ARRAY e_keep_anon LOOP
    IF NOT has_function_privilege('anon', sig, 'EXECUTE') THEN
      RAISE EXCEPTION
        'OVER-REVOKE (Class E): % lost its anon EXECUTE grant. This breaks the public site (login branding / legal pages) or profile-table index maintenance. Restore GRANT EXECUTE ... TO anon.', sig;
    END IF;
  END LOOP;

  -- ----- Class F: log tables must NOT be write-able by anon OR authenticated -----
  -- TRUNCATE is the load-bearing one: RLS and the append-only trigger do not gate it,
  -- so a regressed GRANT ALL leaves a silent path to wipe an audit table.
  -- EXCEPTION user_consents (ADR-0128, migration 20260607120000): it is user-data AND
  -- append-only. authenticated legitimately holds uniform CRUD verbs there (INSERT is
  -- live via the users_insert_own_consents policy; UPDATE/DELETE are inert: no policy
  -- permits the row and the append_only trigger raises). So for user_consents we assert
  -- only what neither RLS nor the trigger gates: TRUNCATE must stay denied for
  -- authenticated, anon must stay fully write-locked, and the append-only trigger
  -- must exist (without it the inert UPDATE/DELETE grants stop being inert).
  FOREACH tbl IN ARRAY f_no_anon_no_auth_write_tables LOOP
    FOREACH write_priv IN ARRAY ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'] LOOP
      IF has_table_privilege('anon', tbl, write_priv) THEN
        RAISE EXCEPTION
          'LOG-TABLE LEAST PRIVILEGE REGRESSED (Class F): % is %-able by anon. Re-apply 20260531213337_logging_audit_hardening.', tbl, write_priv;
      END IF;
      IF tbl <> 'public.user_consents' OR write_priv = 'TRUNCATE' THEN
        IF has_table_privilege('authenticated', tbl, write_priv) THEN
          RAISE EXCEPTION
            'LOG-TABLE LEAST PRIVILEGE REGRESSED (Class F): % is %-able by authenticated. Re-apply 20260531213337_logging_audit_hardening (user_consents CRUD exception: ADR-0128).', tbl, write_priv;
        END IF;
      END IF;
    END LOOP;
  END LOOP;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.user_consents'::regclass
      AND tgname = 'append_only_user_consents' AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class F): append_only_user_consents trigger missing. The authenticated UPDATE/DELETE grants on user_consents (ADR-0128 uniform CRUD) are only safe while this trigger exists.';
  END IF;

  -- ----- Class G: custom access token hook primitives (ADR-0129) -----
  -- The hook runs as supabase_auth_admin during token issuance. Three primitives
  -- must survive a squash, each with a distinct failure mode:
  --   EXECUTE grant lost  -> GoTrue cannot run the hook: ALL logins brick.
  --   SELECT grant lost   -> hook raises, fails open: claim silently absent,
  --                          admins bounced off /admin by the proxy edge-gate.
  --   RLS policy lost     -> FORCE RLS returns 0 rows: everyone silently
  --                          defaults to 'standard', admins bounced off /admin.
  -- Plus least privilege: end users must never EXECUTE the hook.
  IF NOT has_function_privilege('supabase_auth_admin', 'public.custom_access_token_hook(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class G): supabase_auth_admin lost EXECUTE on custom_access_token_hook. ALL logins will brick once GoTrue invokes the hook. Re-apply 20260607130000_custom_access_token_hook.';
  END IF;
  IF NOT has_table_privilege('supabase_auth_admin', 'public.profiles', 'SELECT') THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class G): supabase_auth_admin lost SELECT on profiles. The hook fails open: app_role claim silently absent, admins bounced off /admin. Re-apply 20260607130000_custom_access_token_hook.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles'
      AND policyname = 'profiles_select_auth_admin'
  ) THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class G): profiles_select_auth_admin policy missing. Under FORCE RLS the hook reads 0 rows and defaults everyone to standard: admins lose the claim and get bounced off /admin. Re-apply 20260607130000_custom_access_token_hook.';
  END IF;
  IF has_function_privilege('authenticated', 'public.custom_access_token_hook(jsonb)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.custom_access_token_hook(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class G): custom_access_token_hook is EXECUTE-able by anon/authenticated. Least privilege: only supabase_auth_admin may run it. Re-apply 20260607130000_custom_access_token_hook.';
  END IF;

  -- ----- Class F/PUBLIC: log tables must NOT grant write to PUBLIC -----
  -- PUBLIC is the implicit all-roles grant. anon/authenticated inheritance is already
  -- covered by Class F above; this asserts the PUBLIC grantee directly so a fork's
  -- pg_dump cannot silently re-open a PUBLIC write path. Migration 20260601010317.
  FOREACH tbl IN ARRAY f_no_anon_no_auth_write_tables LOOP
    IF EXISTS (
      SELECT 1
      FROM pg_class c
      CROSS JOIN LATERAL aclexplode(c.relacl) acl
      WHERE c.oid = tbl::regclass
        AND acl.grantee = 0  -- 0 = PUBLIC
        AND acl.privilege_type IN ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')
    ) THEN
      RAISE EXCEPTION
        'LOG-TABLE LEAST PRIVILEGE REGRESSED (Class F/PUBLIC): % grants write to PUBLIC. Re-apply 20260601010317_logging_audit_hardening_followups.', tbl;
    END IF;
  END LOOP;

  -- ----- Class H: every SECURITY DEFINER function has an empty search_path (ADR-0101) -----
  FOR sig IN
    SELECT p.oid::regprocedure::text
    FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.prosecdef
      AND NOT coalesce(p.proconfig, '{}') @> ARRAY['search_path=""']
  LOOP
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class H): % is SECURITY DEFINER without an empty search_path.', sig;
  END LOOP;

  -- ----- Class I: retention purge (ADR-0122) and upload cleanup are scheduled -----
  -- pg_dump omits cron.job rows, so a squash silently stops the purge.
  FOREACH sig IN ARRAY ARRAY[
    'purge-system-logs', 'purge-integration-logs', 'purge-analytics-events',
    'purge-email-logs', 'purge-email-events', 'cleanup-orphan-user-files'
  ] LOOP
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = sig AND active) THEN
      RAISE EXCEPTION
        'POST-SQUASH HARDENING REGRESSED (Class I): cron job % is missing or inactive. Re-apply 20261222045600_reapply_after_squash and 20261222060000_restore_upload_cleanup_job.', sig;
    END IF;
  END LOOP;

  -- ----- Class J: settings the code requires exist without the seed -----
  -- pg_dump --schema-only omits rows; getBrand() throws without app_name.
  FOREACH sig IN ARRAY ARRAY['app_name', 'email_welcome_enabled'] LOOP
    IF NOT EXISTS (SELECT 1 FROM public.app_settings WHERE key = sig AND deleted_at IS NULL) THEN
      RAISE EXCEPTION
        'POST-SQUASH HARDENING REGRESSED (Class J): app_settings row % is missing. Re-apply the insert in 20261222045600_reapply_after_squash.', sig;
    END IF;
  END LOOP;

  RAISE NOTICE 'Post-squash hardening verified: Class A locked, Class B % policies, Class C role-scoped, Class D1 locked (%), Class D2 anon-dropped/auth-kept (%), Class E anon-preserved (%), Class F log-tables write-locked (anon/auth + PUBLIC, %), Class G access-token-hook primitives intact, Class H search_path empty, Class I retention scheduled, Class J required settings present.',
    realtime_policy_count, array_length(d1_no_anon_no_auth, 1), array_length(d2_no_anon_keep_auth, 1), array_length(e_keep_anon, 1), array_length(f_no_anon_no_auth_write_tables, 1);
END $$;
