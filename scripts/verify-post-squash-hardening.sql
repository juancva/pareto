\set ON_ERROR_STOP on

DO $$
DECLARE
  fn_signatures text[] := ARRAY[
    'public.log_audit_event(uuid, text, text, text, jsonb, jsonb, text)',
    'public.log_email(text, text, text, text, text, text, jsonb, uuid)',
    'public.log_event(text, text, text, jsonb)',
    'public.log_integration_event(text, text, integer, text, text, integer)',
    'public.log_analytics_event(uuid, text, jsonb, text)',
    'public.upsert_legal_page(text, text, text, boolean, timestamp with time zone, uuid)'
  ];
  d1_no_anon_no_auth text[] := ARRAY[
    'public.auto_create_profile()',
    'public.sync_profile_email()',
    'public.record_sign_in()',
    'public.record_signup()',
    'public.record_auth_change()',
    'public.clear_unproved_password()',
    'public.record_consent(uuid, text, text, inet, text)',
    'public.broadcast_admin_users_change()',
    'public.broadcast_app_settings_change()',
    'public.broadcast_audit_log_insert()',
    'public.broadcast_legal_pages_change()',
    'public.broadcast_profile_change()',
    'public.enforce_append_only()',
    'public.record_legal_page_version()',
    'public.validate_legal_page_text()',
    'public.has_visible_text(text)',
    'public.protect_profile_fields()',
    'public.set_audit_user()',
    'public.set_updated_at()',
    'public.assert_internal_role(boolean)',
    'public.is_last_active_admin(uuid)',
    'public.is_valid_entity_type(text)',
    'public.has_welcome_email(uuid)',
    'public.get_client_callable_functions()',
    'public.get_tables_without_rls()',
    'public.record_email_event(text, text, text, timestamp with time zone, jsonb)',
    'public.cleanup_orphan_user_files()',
    'public.get_notification_flag(text)',
    'public.purge_system_logs()',
    'public.purge_integration_logs()',
    'public.purge_analytics_events()',
    'public.purge_email_logs()',
    'public.purge_email_events()',
    'public.purge_organization_invitations()',
    'public.get_supabase_login_subject(uuid)',
    'public.only_unlinks_deleted_users(jsonb, jsonb, text[])',
    'public.require_active_user()',
    'public.close_user_sessions(uuid)',
    'public.close_supabase_login_sessions(uuid, uuid)',
    'public.get_client_table_privileges()',
    'public.create_user_file(uuid, text, text, text, bigint, text, text)',
    'public.get_leftover_uploads()',
    'public.keep_organization_owner()',
    'public.lock_organization_as_member(uuid)',
    'public.lock_organizations_of(uuid)',
    'public.need_active_owner_to_return()',
    'public.has_other_active_owner(uuid, uuid)',
    'public.keep_file_in_owner_folder()',
    'public.broadcast_organization_change()',
    'public.broadcast_colleague_change()',
    'public.close_invitations_of_former_member()',
    'public.lock_organization_to_invite(uuid)',
    'public.can_be_used(public.organization_invitations)',
    'public.my_open_invitation(text)',
    'public.create_sign_up_code(text, text)',
    'public.redeem_sign_up_code(text, text)',
    'public.announce_change()',
    'public.who_hears_about_profiles(public.profiles[])',
    'public.who_hears_about_organization_members(public.organization_members[])',
    'public.who_hears_about_organizations(public.organizations[])',
    'public.who_hears_about_organization_invitations(public.organization_invitations[])',
    'public.who_hears_about_app_settings(public.app_settings[])',
    'public.who_hears_about_legal_pages(public.legal_pages[])',
    'public.who_hears_about_audit_logs(public.audit_logs[])'
  ];
  d2_no_anon_keep_auth text[] := ARRAY[
    'public.is_admin()',
    'public.is_active_user()',
    'public.is_org_admin(uuid)',
    'public.my_memberships()',
    'public.open_my_organization(uuid)',
    'public.invite_to_organization(uuid, text, text)',
    'public.get_organization_invitations(uuid)',
    'public.revoke_organization_invitation(uuid, uuid)',
    'public.get_my_invitation(text)',
    'public.answer_my_invitation(text, boolean)',
    'public.admin_update_user_profile(uuid, text, text, text, boolean, timestamp with time zone)',
    'public.update_user_app_role(uuid, text, timestamp with time zone)',
    'public.update_member_role(uuid, text, uuid)',
    'public.deactivate_user(uuid)',
    'public.reactivate_user(uuid)',
    'public.upsert_app_setting(text, jsonb, text, text, boolean, timestamp with time zone)',
    'public.update_notification_flag(text, boolean)',
    'public.get_admin_users(integer, integer, text, text, text, text, text)',
    'public.get_admin_audit_logs(text, integer, text, uuid, text, text, timestamp with time zone, timestamp with time zone)',
    'public.get_app_settings()',
    'public.get_organization_members(uuid, integer, integer, text)',
    'public.get_my_organizations()',
    'public.get_my_profile()',
    'public.update_my_profile(text, text, text, text, text, boolean, boolean, boolean, boolean)',
    'public.update_organization_name(uuid, text)',
    'public.remove_organization_member(uuid, uuid)',
    'public.touch_user_activity()',
    'public.log_storage_integration(text, boolean, integer, integer)',
    'public.check_user_consent(text, text)',
    'public.get_notification_flags()',
    'public.confirm_user_file(uuid, text, uuid)',
    'public.soft_delete_user_file(uuid)'
  ];
  e_keep_anon text[] := ARRAY[
    'public.get_public_app_settings()',
    'public.get_legal_page(text)',
    'public.get_all_legal_pages()',
    'public.immutable_unaccent(text)'
  ];
  sig text;
  realtime_policy_count int;
  storage_unsafe_count int;
BEGIN
  FOREACH sig IN ARRAY fn_signatures LOOP
    IF has_function_privilege('authenticated', sig, 'EXECUTE')
       OR has_function_privilege('anon', sig, 'EXECUTE') THEN
      RAISE EXCEPTION
        'POST-SQUASH HARDENING REGRESSED (Class A): % is EXECUTE-able by anon/authenticated. Restore REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated.', sig;
    END IF;
  END LOOP;

  SELECT count(*) INTO realtime_policy_count
  FROM pg_policies
  WHERE schemaname = 'realtime' AND tablename = 'messages'
    AND policyname IN (
      'Admin realtime topics',
      'App settings topic all authenticated',
      'App settings topic anon',
      'Legal pages topic public',
      'Profile topic owner only',
      'Public topic everyone'
    );
  IF realtime_policy_count < 6 THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class B): realtime.messages is missing one of the 6 named topic policies (Admin realtime topics, App settings topic all authenticated, App settings topic anon, Legal pages topic public, Profile topic owner only, Public topic everyone); found % of 6. Private broadcasts are silently dropped.', realtime_policy_count;
  END IF;

  SELECT count(*) INTO storage_unsafe_count
  FROM pg_policies
  WHERE schemaname = 'storage' AND tablename = 'objects'
    AND NOT (cmd = 'SELECT' AND qual = '(bucket_id = ''app-assets''::text)')
    AND (
      roles <> '{authenticated}'
      OR EXISTS (
        SELECT FROM unnest(ARRAY[qual, with_check]) AS rule
        WHERE NOT CASE
          WHEN rule ~ '''app-assets''' THEN rule ~ '^\(\(bucket_id = ''app-assets''::text\) AND \( SELECT (public\.)?is_admin\(\) AS is_admin\)\)$'
          ELSE rule ~ 'is_active_user\(\)'
            AND regexp_replace(rule, ' OR \( SELECT (public\.)?is_admin\(\) AS is_admin\)', '') !~ ' OR '
            AND rule ~ 'foldername\(name\)\)\[1\] = \(\( SELECT (public\.)?get_my_actor_id\(\)'
        END
      )
    );
  IF storage_unsafe_count > 0 THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class C): % storage policies let in signed-out or deactivated users, or let one user list the files of another. Restore them TO authenticated, each checking public.is_active_user(), or public.is_admin() for app-assets; those on any other bucket also compare the folder with public.get_my_actor_id().', storage_unsafe_count;
  END IF;

  IF EXISTS (
    SELECT FROM pg_policies
    WHERE schemaname IN ('public', 'storage', 'realtime')
      AND concat_ws(' ', qual, with_check) ~* 'auth\.uid\s*\('
  ) OR EXISTS (
    SELECT FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace AND prosrc ~* 'auth\.uid\s*\('
  ) THEN
    RAISE EXCEPTION 'Business authorization must use public.get_my_actor_id() instead of auth.uid()';
  END IF;

  FOREACH sig IN ARRAY d1_no_anon_no_auth LOOP
    IF has_function_privilege('authenticated', sig, 'EXECUTE')
       OR has_function_privilege('anon', sig, 'EXECUTE') THEN
      RAISE EXCEPTION
        'ANON-GRANT LEAST PRIVILEGE REGRESSED (Class D1): % is EXECUTE-able by anon/authenticated. Restore REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated.', sig;
    END IF;
  END LOOP;

  FOREACH sig IN ARRAY d2_no_anon_keep_auth LOOP
    IF has_function_privilege('anon', sig, 'EXECUTE') THEN
      RAISE EXCEPTION
        'ANON-GRANT LEAST PRIVILEGE REGRESSED (Class D2): % is still EXECUTE-able by anon. Restore REVOKE EXECUTE ... FROM PUBLIC, anon.', sig;
    END IF;
    IF NOT has_function_privilege('authenticated', sig, 'EXECUTE') THEN
      RAISE EXCEPTION
        'OVER-REVOKE (Class D2): % lost its authenticated EXECUTE grant. This breaks RLS evaluation or the authenticated RPC surface. Restore GRANT EXECUTE ... TO authenticated.', sig;
    END IF;
  END LOOP;

  FOREACH sig IN ARRAY e_keep_anon LOOP
    IF NOT has_function_privilege('anon', sig, 'EXECUTE') THEN
      RAISE EXCEPTION
        'OVER-REVOKE (Class E): % lost its anon EXECUTE grant. This breaks the public site (login branding / legal pages) or profile-table index maintenance. Restore GRANT EXECUTE ... TO anon.', sig;
    END IF;
  END LOOP;

  FOR sig IN
    SELECT format('%s has %s on %s', grantee, privilege, table_name)
    FROM public.get_client_table_privileges()
    WHERE privilege <> 'SELECT'
  LOOP
    RAISE EXCEPTION
      'CLIENT WRITE GRANT REGRESSED (Class F): %. Revoke it: browser roles only read tables (ADR-0140).', sig;
  END LOOP;
  FOR sig IN
    SELECT format('%s on %s', attname, attrelid::regclass)
    FROM pg_attribute
    WHERE attrelid IN ('public.app_settings'::regclass, 'public.legal_pages'::regclass)
      AND attname IN ('created_by', 'updated_by', 'deleted_by')
      AND (has_column_privilege('anon', attrelid, attnum, 'SELECT')
        OR has_column_privilege('authenticated', attrelid, attnum, 'SELECT'))
  LOOP
    RAISE EXCEPTION
      'CLIENT READ GRANT REGRESSED (Class F): browser roles can read %. Revoke SELECT on the table and grant it on every column except created_by, updated_by and deleted_by.', sig;
  END LOOP;
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND cmd <> 'SELECT'
      AND policyname ~ '^(files|temp)_'
  ) THEN
    RAISE EXCEPTION
      'CLIENT WRITE POLICY REGRESSED (Class F): the files or temp bucket accepts an upload without a signed URL. Drop the files_ and temp_ write policies on storage.objects (ADR-0140).';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_class, aclexplode(relacl)
    WHERE oid = 'public.audit_logs'::regclass AND grantee = 'service_role'::regrole
      AND privilege_type NOT IN ('SELECT', 'INSERT')
  ) THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class F): service_role can do more than read and add rows in audit_logs. Restore REVOKE ALL, then GRANT SELECT, INSERT (ADR-0142).';
  END IF;

  FOREACH sig IN ARRAY ARRAY['audit_logs', 'user_consents', 'legal_page_versions'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgrelid = format('public.%I', sig)::regclass
        AND tgname = 'append_only_' || sig AND tgenabled = 'O'
    ) THEN
      RAISE EXCEPTION
        'POST-SQUASH HARDENING REGRESSED (Class F): trigger append_only_% is missing or disabled. Evidence in % could be rewritten.', sig, sig;
    END IF;

    BEGIN
      PERFORM set_config('app.purge_context', 'true', true);
      IF sig = 'audit_logs' THEN
        INSERT INTO public.audit_logs (action) VALUES ('hardening.probe');
        DELETE FROM public.audit_logs WHERE action = 'hardening.probe';
      ELSIF sig = 'legal_page_versions' THEN
        INSERT INTO public.legal_page_versions (slug, version, title, content_html)
        VALUES ('terms', 2147483647, 'hardening.probe', 'hardening.probe');
        DELETE FROM public.legal_page_versions WHERE title = 'hardening.probe';
      ELSE
        INSERT INTO public.user_consents (document_type, document_version)
        VALUES ('terms_of_service', 'hardening.probe');
        DELETE FROM public.user_consents WHERE document_version = 'hardening.probe';
      END IF;
      RAISE EXCEPTION
        'POST-SQUASH HARDENING REGRESSED (Class F): a retention purge can delete from %. Take it off the list in enforce_append_only().', sig;
    EXCEPTION
      WHEN insufficient_privilege THEN
        IF SQLERRM NOT LIKE '%append-only%' THEN RAISE; END IF;
    END;
  END LOOP;

  FOREACH sig IN ARRAY ARRAY['record_legal_pages_version', 'validate_legal_pages_text'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgrelid = 'public.legal_pages'::regclass AND tgname = sig AND tgenabled = 'O'
    ) THEN
      RAISE EXCEPTION
        'POST-SQUASH HARDENING REGRESSED (Class F): trigger % on legal_pages is missing or disabled. A published legal text can change without a new version, or be empty, so a consent no longer names one text.', sig;
    END IF;
  END LOOP;
  IF EXISTS (
    SELECT 1 FROM public.legal_pages lp
    WHERE lp.is_published AND lp.deleted_at IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.legal_page_versions v
        WHERE v.slug = lp.slug AND v.version = lp.version
          AND v.title = lp.title AND v.content_html = lp.content_html
      )
  ) THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class F): a published legal page has no version with its text. Save the page again, or backfill legal_page_versions.';
  END IF;

  IF NOT has_function_privilege('supabase_auth_admin', 'public.custom_access_token_hook(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class G): supabase_auth_admin lost EXECUTE on custom_access_token_hook. ALL logins will brick once GoTrue invokes the hook. Restore GRANT EXECUTE ... TO supabase_auth_admin.';
  END IF;
  IF NOT has_table_privilege('supabase_auth_admin', 'public.profiles', 'SELECT') THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class G): supabase_auth_admin lost SELECT on profiles. The hook fails open: app_role claim silently absent, role routing falls back to the database. Restore GRANT SELECT ON public.profiles TO supabase_auth_admin.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles'
      AND policyname = 'profiles_select_auth_admin'
  ) THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class G): profiles_select_auth_admin policy missing. Under FORCE RLS the hook reads 0 rows and defaults everyone to standard: admins lose the claim and get bounced off /admin. Restore the policy: FOR SELECT TO supabase_auth_admin USING (true).';
  END IF;
  IF has_function_privilege('authenticated', 'public.custom_access_token_hook(jsonb)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.custom_access_token_hook(jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class G): custom_access_token_hook is EXECUTE-able by anon/authenticated. Least privilege: only supabase_auth_admin may run it. Restore REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated.';
  END IF;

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

  FOREACH sig IN ARRAY ARRAY[
    'purge-system-logs', 'purge-integration-logs', 'purge-analytics-events',
    'purge-email-logs', 'purge-email-events', 'cleanup-orphan-user-files',
    'purge-organization-invitations'
  ] LOOP
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = sig AND active) THEN
      RAISE EXCEPTION
        'POST-SQUASH HARDENING REGRESSED (Class I): cron job % is missing or inactive. Schedule it again with cron.schedule (ADR-0122).', sig;
    END IF;
  END LOOP;

  FOREACH sig IN ARRAY ARRAY['app_name', 'email_welcome_enabled'] LOOP
    IF NOT EXISTS (SELECT 1 FROM public.app_settings WHERE key = sig AND deleted_at IS NULL) THEN
      RAISE EXCEPTION
        'POST-SQUASH HARDENING REGRESSED (Class J): app_settings row % is missing. Insert it again with its default value.', sig;
    END IF;
  END LOOP;

  FOREACH sig IN ARRAY ARRAY[
    'on_auth_user_created', 'on_auth_user_email_changed',
    'on_auth_user_password_changed', 'on_auth_user_email_confirmed',
    'on_auth_user_email_change_requested',
    'on_auth_user_created_confirmed', 'on_auth_user_first_confirmed',
    'on_auth_user_email_proved'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgrelid = 'auth.users'::regclass AND tgname = sig AND NOT tgisinternal
    ) THEN
      RAISE EXCEPTION
        'POST-SQUASH HARDENING REGRESSED (Class K): trigger % on auth.users is missing. Profiles stop following their auth user, a password outlives the proof of the email, or sign-ups, password changes and email changes leave no audit row.', sig;
    END IF;
  END LOOP;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'auth.sessions'::regclass
      AND tgname = 'on_auth_session_created' AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION
      'POST-SQUASH HARDENING REGRESSED (Class K): trigger on_auth_session_created on auth.sessions is missing. Sign-ins leave no audit row.';
  END IF;

  FOREACH sig IN ARRAY ARRAY['files', 'temp', 'avatars', 'app-assets'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM storage.buckets
      WHERE id = sig AND file_size_limit IS NOT NULL AND allowed_mime_types IS NOT NULL
    ) THEN
      RAISE EXCEPTION
        'POST-SQUASH HARDENING REGRESSED (Class L): bucket % is missing or accepts any size or type. Insert it again with its limits.', sig;
    END IF;
  END LOOP;

  RAISE NOTICE 'Post-squash hardening verified: Class A locked, Class B % policies, Class C role-scoped, Class D1 locked (%), Class D2 anon-dropped/auth-kept (%), Class E anon-preserved (%), Class F tables read-only for browser roles and evidence append-only, Class G access-token-hook primitives intact, Class H search_path empty, Class I retention scheduled, Class J required settings present, Class K auth triggers present, Class L bucket limits present.',
    realtime_policy_count, array_length(d1_no_anon_no_auth, 1), array_length(d2_no_anon_keep_auth, 1), array_length(e_keep_anon, 1);
END $$;
