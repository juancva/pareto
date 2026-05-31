-- Post-Squash Hardening Verification Probe
--
-- Asserts the three security primitives that `supabase db dump` (pg_dump) drops
-- on every squash (ADR-0096 / agent-os/standards/supabase/post-squash-hardening.md).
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
    'public.bulk_insert_notifications(jsonb)',
    'public.create_notification(uuid, text, text, text, jsonb, uuid)',
    'public.get_push_tokens_for_users(uuid[])',
    'public.upsert_legal_page(text, text, text, boolean, timestamp with time zone, uuid)'
  ];
  sig text;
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
  -- Assert the three NAMED policies exist (not just a count >= 3): a future
  -- squash could drop "Admin realtime topics" yet leave three unrelated policies
  -- and pass a bare count. Mirrors the by-name check used for Class C.
  SELECT count(*) INTO realtime_policy_count
  FROM pg_policies
  WHERE schemaname = 'realtime' AND tablename = 'messages'
    AND policyname IN (
      'Admin realtime topics',
      'App settings topic all authenticated',
      'Profile topic owner only'
    );
  IF realtime_policy_count < 3 THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class B): realtime.messages is missing one of the 3 named topic policies (Admin realtime topics, App settings topic all authenticated, Profile topic owner only); found % of 3. Private broadcasts are silently dropped.', realtime_policy_count;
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

  RAISE NOTICE 'Post-squash hardening verified: Class A locked, Class B % policies, Class C role-scoped.', realtime_policy_count;
END $$;
