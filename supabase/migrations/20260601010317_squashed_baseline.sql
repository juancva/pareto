


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE EXTENSION IF NOT EXISTS "pg_cron" WITH SCHEMA "pg_catalog";






CREATE EXTENSION IF NOT EXISTS "pg_net" WITH SCHEMA "extensions";






COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "hypopg" WITH SCHEMA "public";






CREATE EXTENSION IF NOT EXISTS "index_advisor" WITH SCHEMA "public";






CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";






CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "unaccent" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "public"."admin_update_user_profile"("p_user_id" "uuid", "p_first_name" "text" DEFAULT NULL::"text", "p_last_name" "text" DEFAULT NULL::"text", "p_avatar_url" "text" DEFAULT NULL::"text", "p_clear_avatar" boolean DEFAULT false) RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_actor_id    uuid;
  v_before      public.profiles;
  v_after       public.profiles;
  v_before_data jsonb;
  v_after_data  jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_actor_id := auth.uid();

  SELECT * INTO v_before
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- No bypass: none of (first_name, last_name, avatar_url, updated_at) is
  -- a protected column on profiles. Removing the prior app.bypass_trigger
  -- closes the trigger-bypass scope finding.
  UPDATE public.profiles
     SET first_name = COALESCE(p_first_name, first_name),
         last_name  = COALESCE(p_last_name,  last_name),
         avatar_url = CASE
                        WHEN p_clear_avatar THEN NULL
                        ELSE COALESCE(p_avatar_url, avatar_url)
                      END,
         updated_at = now()
   WHERE id = p_user_id
   RETURNING * INTO v_after;

  -- Silent-success guard (from 20260514040329): catch a future WHERE drift.
  IF v_after.id IS NULL THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002', HINT = 'profile_update_no_rows';
  END IF;

  -- Audit only the fields that actually changed.
  v_before_data := '{}'::jsonb;
  v_after_data  := '{}'::jsonb;

  IF v_before.first_name IS DISTINCT FROM v_after.first_name THEN
    v_before_data := v_before_data || jsonb_build_object('first_name', v_before.first_name);
    v_after_data  := v_after_data  || jsonb_build_object('first_name', v_after.first_name);
  END IF;

  IF v_before.last_name IS DISTINCT FROM v_after.last_name THEN
    v_before_data := v_before_data || jsonb_build_object('last_name', v_before.last_name);
    v_after_data  := v_after_data  || jsonb_build_object('last_name', v_after.last_name);
  END IF;

  IF v_before.avatar_url IS DISTINCT FROM v_after.avatar_url THEN
    v_before_data := v_before_data || jsonb_build_object('avatar_url', v_before.avatar_url);
    v_after_data  := v_after_data  || jsonb_build_object('avatar_url', v_after.avatar_url);
  END IF;

  -- Direct INSERT (skips assert_internal_role gate which would reject authenticated
  -- callers). This RPC is SECURITY DEFINER owned by postgres, so INSERT privilege is
  -- held. Mirrors update_user_app_role / update_member_role (2026-05-23 regression fix).
  IF v_after_data <> '{}'::jsonb THEN
    INSERT INTO public.audit_logs (
      user_id, action, entity_type, entity_id, before_data, after_data
    ) VALUES (
      v_actor_id,
      'user.profile_updated',
      'user',
      p_user_id::text,
      v_before_data,
      v_after_data
    );
  END IF;

  RETURN json_build_object(
    'id',         v_after.id,
    'first_name', v_after.first_name,
    'last_name',  v_after.last_name,
    'avatar_url', v_after.avatar_url,
    'updated_at', v_after.updated_at
  );
END;
$$;


ALTER FUNCTION "public"."admin_update_user_profile"("p_user_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_avatar_url" "text", "p_clear_avatar" boolean) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."admin_update_user_profile"("p_user_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_avatar_url" "text", "p_clear_avatar" boolean) IS 'Admin edits another user profile (name/avatar). is_admin() guard, post-UPDATE null check (2026-05-14), audit row via DIRECT INSERT into audit_logs (NOT log_audit_event, whose role gate rejects authenticated callers; fix 2026-05-25). No trigger bypass: none of the mutated columns is protected.';



CREATE OR REPLACE FUNCTION "public"."assert_internal_role"("p_allow_direct" boolean DEFAULT false) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_role text;
BEGIN
  v_role := current_setting('role', true);

  -- Direct-OK mode: accept literal 'none' (direct psql in seeds/migrations).
  -- NULL is still rejected: a truly missing GUC is suspicious in any context.
  IF p_allow_direct AND v_role = 'none' THEN
    RETURN;
  END IF;

  -- Strict path: positive allowlist, fails closed on NULL.
  IF v_role IS NULL
     OR v_role NOT IN ('service_role', 'supabase_admin', 'postgres') THEN
    RAISE EXCEPTION 'service_role required'
      USING ERRCODE = '42501';
  END IF;
END;
$$;


ALTER FUNCTION "public"."assert_internal_role"("p_allow_direct" boolean) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."assert_internal_role"("p_allow_direct" boolean) IS 'Defense-in-depth role gate for SECURITY DEFINER internal RPCs. Default mode (p_allow_direct=false) accepts service_role/supabase_admin/postgres and fails closed on NULL or other roles. Pass p_allow_direct=>true to also accept ''none'' (direct psql in seeds/migrations). Standard: supabase/security-definer-trigger-bypass.';



CREATE OR REPLACE FUNCTION "public"."auto_create_profile"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_org_id       uuid;
  v_display_name text;
BEGIN
  -- S2-EC03: idempotency guard. If a profile already exists for this auth user,
  -- return silently. Prevents duplicate-key crashes if the trigger somehow
  -- fires twice (replay, retry, manual fix-up scripts).
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id) THEN
    RETURN NEW;
  END IF;

  v_display_name := LEFT(TRIM(COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    split_part(NEW.email, '@', 1)
  )), 85);

  INSERT INTO public.organizations (name, slug, is_name_custom, created_by, updated_by)
  VALUES (
    v_display_name || '''s organization',
    'org-' || gen_random_uuid()::text,
    false,
    NEW.id,
    NEW.id
  )
  RETURNING id INTO v_org_id;

  INSERT INTO public.profiles (id, email, first_name, last_name, organization_id, app_role, org_role, created_by, updated_by)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'last_name'), ''),
    v_org_id,
    'standard',
    'owner',
    NEW.id,
    NEW.id
  );

  RETURN NEW;

EXCEPTION WHEN OTHERS THEN
  PERFORM public.log_event(
    'error',
    'trigger/auto_create_profile',
    'Failed to create org or profile for user ' || NEW.id::text,
    jsonb_build_object(
      'user_id',   NEW.id,
      'email',     NEW.email,
      'sqlerrm',   SQLERRM,
      'sqlstate',  SQLSTATE
    )
  );
  RAISE;
END;
$$;


ALTER FUNCTION "public"."auto_create_profile"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."auto_create_profile"() IS 'Auto-creates organization and profile with owner role when a new auth.users row is inserted. Idempotent (front-guards on existing profile). EXCEPTION block logs + re-raises on failure to ensure auth user creation also aborts (no ghost users without profiles).';



CREATE OR REPLACE FUNCTION "public"."broadcast_admin_users_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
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


ALTER FUNCTION "public"."broadcast_admin_users_change"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."broadcast_admin_users_change"() IS 'Broadcasts a private Realtime event on admin-relevant profiles changes. Consumer: useAdminUsers via use-realtime-channel.ts. Topic ACL: realtime.messages SELECT policy "Admin realtime topics".';



CREATE OR REPLACE FUNCTION "public"."broadcast_app_settings_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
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


ALTER FUNCTION "public"."broadcast_app_settings_change"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."broadcast_app_settings_change"() IS 'Broadcasts a private Realtime event on app_settings UPDATE. Consumer: useNotificationFlags via use-realtime-channel.ts. Topic ACL: realtime.messages SELECT policy "Admin realtime topics".';



CREATE OR REPLACE FUNCTION "public"."broadcast_audit_log_insert"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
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


ALTER FUNCTION "public"."broadcast_audit_log_insert"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."broadcast_audit_log_insert"() IS 'Broadcasts a private Realtime event on audit_logs INSERT. Consumer: useAdminAuditLogs via use-realtime-channel.ts. Topic ACL: realtime.messages SELECT policy "Admin realtime topics".';



CREATE OR REPLACE FUNCTION "public"."broadcast_legal_pages_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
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


ALTER FUNCTION "public"."broadcast_legal_pages_change"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."broadcast_legal_pages_change"() IS 'Broadcasts a private Realtime event on legal_pages changes. Consumer: useLegalPages via use-realtime-channel.ts (admin settings tab only; public legal pages SSR-render the row, no realtime). Topic ACL: realtime.messages SELECT policy "Admin realtime topics".';



CREATE OR REPLACE FUNCTION "public"."broadcast_profile_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  -- private=true: receivers must pass the realtime.messages SELECT policy below
  -- (only the owner of the topic). Payload stripped to the event marker so
  -- even a topic-policy regression cannot leak fields beyond "something changed".
  PERFORM realtime.send(
    jsonb_build_object('event', 'profile_updated'),
    'profile_updated',
    'user:' || NEW.id || ':profile',
    true
  );
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."broadcast_profile_change"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."broadcast_profile_change"() IS 'Broadcasts a private Realtime event on profile changes. Consumer: packages/hooks/src/use-realtime-profile.ts. Topic ACL: realtime.messages SELECT policy "Profile topic owner only".';



CREATE OR REPLACE FUNCTION "public"."bulk_insert_notifications"("p_rows" "jsonb") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_result json;
BEGIN
  -- Fail-closed: only service_role / supabase_admin / postgres, or direct psql ('none').
  -- Rejects a NULL role GUC (the prior inline check let NULL through).
  PERFORM public.assert_internal_role(p_allow_direct => true);

  -- p_rows: [{user_id, title, body, type, metadata}]
  WITH inserted AS (
    INSERT INTO public.notifications (user_id, title, body, type, metadata)
    SELECT
      (r->>'user_id')::uuid,
      r->>'title',
      r->>'body',
      COALESCE(r->>'type', 'info'),
      COALESCE(r->'metadata', '{}'::jsonb)
    FROM jsonb_array_elements(p_rows) AS r
    RETURNING id, user_id
  )
  SELECT coalesce(
    json_agg(json_build_object('id', i.id, 'user_id', i.user_id)),
    '[]'::json
  ) INTO v_result
  FROM inserted i;

  RETURN json_build_object('data', v_result, 'error', null);
END;
$$;


ALTER FUNCTION "public"."bulk_insert_notifications"("p_rows" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."bulk_insert_notifications"("p_rows" "jsonb") IS 'Batch insert notifications. Internal: service_role only. Call via send-push Edge Function which uses the service client. Direct authenticated callers are blocked by REVOKE and by the internal current_setting(''role'') gate (defense-in-depth).';



CREATE OR REPLACE FUNCTION "public"."check_user_consent"("p_document_type" "text", "p_document_version" "text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  -- Validate authentication
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.user_consents
    WHERE user_id = (SELECT auth.uid())
      AND document_type = p_document_type
      AND document_version = p_document_version
      AND accepted = true
  );
END;
$$;


ALTER FUNCTION "public"."check_user_consent"("p_document_type" "text", "p_document_version" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."check_user_consent"("p_document_type" "text", "p_document_version" "text") IS 'Returns true if the current user has accepted the specified document type and version. Consumer: frontend consent checks.';



CREATE OR REPLACE FUNCTION "public"."cleanup_orphan_user_files"() RETURNS TABLE("deleted_count" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_count int;
BEGIN
  WITH deleted AS (
    UPDATE public.user_files uf
       SET deleted_at = pg_catalog.now(),
           deleted_by = NULL
     WHERE uf.deleted_at IS NULL
       AND uf.is_confirmed = false
       AND uf.created_at < pg_catalog.now() - INTERVAL '24 hours'
    RETURNING uf.id
  )
  SELECT pg_catalog.count(*) INTO v_count FROM deleted;
  RETURN QUERY SELECT v_count;
END;
$$;


ALTER FUNCTION "public"."cleanup_orphan_user_files"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."cleanup_orphan_user_files"() IS 'Janitor: soft-deletes orphan user_files rows (is_confirmed=false, >24h old). Direction A only: NEVER touches storage.objects. T3-3.';



CREATE OR REPLACE FUNCTION "public"."confirm_user_file"("p_file_id" "uuid", "p_entity_type" "text", "p_entity_id" "uuid") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_uid          uuid;
  v_owner        uuid;
  v_confirmed    boolean;
  v_existing_et  text;
  v_existing_eid uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  IF p_file_id IS NULL THEN
    RAISE EXCEPTION 'file_id is required'
      USING ERRCODE = '22023';
  END IF;
  IF p_entity_type IS NULL OR length(trim(p_entity_type)) = 0 THEN
    RAISE EXCEPTION 'entity_type is required'
      USING ERRCODE = '22023';
  END IF;
  IF p_entity_id IS NULL THEN
    RAISE EXCEPTION 'entity_id is required'
      USING ERRCODE = '22023';
  END IF;

  -- Allowlist: entity_type must be a known value (defense in depth against direct RPC callers).
  IF NOT public.is_valid_entity_type(p_entity_type) THEN
    RAISE EXCEPTION 'Invalid entity_type: %', p_entity_type
      USING ERRCODE = '22023';
  END IF;

  SELECT user_id, is_confirmed, entity_type, entity_id
    INTO v_owner, v_confirmed, v_existing_et, v_existing_eid
    FROM public.user_files
    WHERE id = p_file_id
      AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'File not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_owner <> v_uid THEN
    RAISE EXCEPTION 'You do not own this file'
      USING ERRCODE = '42501';
  END IF;

  -- Idempotent: same entity already confirmed -> short-circuit success
  IF v_confirmed = true
     AND v_existing_et = p_entity_type
     AND v_existing_eid IS NOT DISTINCT FROM p_entity_id
  THEN
    RETURN json_build_object('confirmed', true, 'was_idempotent', true);
  END IF;

  -- Different entity already confirmed -> conflict
  IF v_confirmed = true THEN
    RAISE EXCEPTION 'File already confirmed for a different entity'
      USING ERRCODE = '40001';
  END IF;

  UPDATE public.user_files
     SET is_confirmed = true,
         entity_type  = p_entity_type,
         entity_id    = p_entity_id,
         confirmed_at = now(),
         updated_by   = v_uid
   WHERE id = p_file_id
     AND user_id = v_uid
     AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'File not found or not owned by caller'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN json_build_object('confirmed', true, 'was_idempotent', false);
END;
$$;


ALTER FUNCTION "public"."confirm_user_file"("p_file_id" "uuid", "p_entity_type" "text", "p_entity_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."confirm_user_file"("p_file_id" "uuid", "p_entity_type" "text", "p_entity_id" "uuid") IS 'Confirms a previously created user_files row by linking it to an entity. Idempotent: re-confirming the same entity returns was_idempotent=true. Consumer: packages/storage/src/file.ts (linkFile). KNOWN GAP (T3-5): does not verify caller owns the target entity; relies on RLS on user_files as the sole guard. Deferred until entity-ownership API lands.';



CREATE OR REPLACE FUNCTION "public"."create_notification"("p_user_id" "uuid", "p_title" "text", "p_body" "text" DEFAULT NULL::"text", "p_type" "text" DEFAULT 'info'::"text", "p_metadata" "jsonb" DEFAULT '{}'::"jsonb", "p_created_by" "uuid" DEFAULT NULL::"uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  -- Defense-in-depth role gate. Mirrors bulk_insert_notifications pattern.
  -- p_allow_direct => true so seeds and direct psql migrations still work.
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.notifications (user_id, title, body, type, metadata, created_by, updated_by)
  VALUES (p_user_id, p_title, p_body, p_type, p_metadata, p_created_by, p_created_by);
END;
$$;


ALTER FUNCTION "public"."create_notification"("p_user_id" "uuid", "p_title" "text", "p_body" "text", "p_type" "text", "p_metadata" "jsonb", "p_created_by" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."create_notification"("p_user_id" "uuid", "p_title" "text", "p_body" "text", "p_type" "text", "p_metadata" "jsonb", "p_created_by" "uuid") IS 'Creates a notification for a user. service_role only via assert_internal_role + REVOKE from anon/authenticated. p_allow_direct => true so seeds can backfill. Standard: supabase/security-definer-trigger-bypass.';



CREATE OR REPLACE FUNCTION "public"."create_user_file"("p_bucket" "text", "p_storage_path" "text", "p_file_name" "text", "p_file_size" bigint, "p_mime_type" "text", "p_entity_type" "text" DEFAULT NULL::"text") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_uid     uuid;
  v_file_id uuid;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  IF p_bucket IS NULL OR length(trim(p_bucket)) = 0 THEN
    RAISE EXCEPTION 'bucket is required'
      USING ERRCODE = '22023';
  END IF;
  IF p_storage_path IS NULL OR length(trim(p_storage_path)) = 0 THEN
    RAISE EXCEPTION 'storage_path is required'
      USING ERRCODE = '22023';
  END IF;

  -- SEC-S2-002: storage_path must be owned by the caller (UID prefix).
  -- Matches the storage policy contract: bucket policies enforce {uid}/<path> at
  -- the binary layer; this enforces the same at the metadata layer.
  IF p_storage_path !~ ('^' || v_uid::text || '/') THEN
    RAISE EXCEPTION 'storage_path must be prefixed with caller UID'
      USING ERRCODE = '42501';
  END IF;

  IF p_file_name IS NULL OR length(trim(p_file_name)) = 0 THEN
    RAISE EXCEPTION 'file_name is required'
      USING ERRCODE = '22023';
  END IF;
  IF p_file_size IS NULL OR p_file_size <= 0 THEN
    RAISE EXCEPTION 'file_size must be positive'
      USING ERRCODE = '22023';
  END IF;
  IF p_mime_type IS NULL OR length(trim(p_mime_type)) = 0 THEN
    RAISE EXCEPTION 'mime_type is required'
      USING ERRCODE = '22023';
  END IF;

  IF p_entity_type IS NOT NULL AND NOT public.is_valid_entity_type(p_entity_type) THEN
    RAISE EXCEPTION 'Invalid entity_type: %', p_entity_type
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.user_files (
    user_id, bucket, storage_path, file_name, file_size, mime_type,
    entity_type, is_confirmed, created_by, updated_by
  ) VALUES (
    v_uid, p_bucket, p_storage_path, p_file_name, p_file_size, p_mime_type,
    p_entity_type, false, v_uid, v_uid
  )
  RETURNING id INTO v_file_id;

  RETURN json_build_object('file_id', v_file_id);
END;
$$;


ALTER FUNCTION "public"."create_user_file"("p_bucket" "text", "p_storage_path" "text", "p_file_name" "text", "p_file_size" bigint, "p_mime_type" "text", "p_entity_type" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."create_user_file"("p_bucket" "text", "p_storage_path" "text", "p_file_name" "text", "p_file_size" bigint, "p_mime_type" "text", "p_entity_type" "text") IS 'Creates an unconfirmed user_files tracking row owned by the caller. Returns {file_id}. Consumer: apps/web/lib/storage/file-actions.ts.';



CREATE OR REPLACE FUNCTION "public"."deactivate_user"("p_user_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_current_state record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  SELECT id, is_active
  INTO v_current_state
  FROM public.profiles
  WHERE id = p_user_id
    AND deleted_at IS NULL;

  IF v_current_state.id IS NULL THEN
    RAISE EXCEPTION 'User not found'
      USING ERRCODE = '42501';
  END IF;

  IF v_current_state.is_active = false THEN
    RETURN jsonb_build_object('status', 'no_change', 'user_id', p_user_id);
  END IF;

  IF public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot deactivate the last active admin'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Cannot deactivate yourself. Use account settings instead.'
      USING ERRCODE = '42501';
  END IF;

  -- Narrow bypass: only the three columns this RPC mutates.
  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = false,
      deactivated_at  = now(),
      deactivated_by  = (SELECT auth.uid()),
      updated_by      = (SELECT auth.uid())
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;


ALTER FUNCTION "public"."deactivate_user"("p_user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."deactivate_user"("p_user_id" "uuid") IS 'Idempotent deactivate; returns {status, user_id}. Check order: admin, exists, no_change, last_admin, self, update. Narrow bypass for is_active,deactivated_at,deactivated_by per security-definer-trigger-bypass standard.';



CREATE OR REPLACE FUNCTION "public"."delete_stale_push_tokens"("p_pairs" "jsonb") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_deleted int;
BEGIN
  PERFORM public.assert_internal_role();

  DELETE FROM public.push_tokens pt
  USING (
    SELECT (r->>'user_id')::uuid AS uid, r->>'token' AS tkn
    FROM jsonb_array_elements(p_pairs) AS r
  ) pairs
  WHERE pt.user_id = pairs.uid
    AND pt.token   = pairs.tkn;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;


ALTER FUNCTION "public"."delete_stale_push_tokens"("p_pairs" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."delete_stale_push_tokens"("p_pairs" "jsonb") IS 'Delete stale push tokens by (user_id, token) pairs. Internal: service_role only (Edge Functions). Role gate via public.assert_internal_role() (strict mode, fails closed on NULL/none).';



CREATE OR REPLACE FUNCTION "public"."enforce_append_only"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_catalog'
    AS $$
BEGIN
  -- Privileged purge bypass: set ONLY inside the SECURITY DEFINER service_role
  -- purge_* functions (assert_internal_role + set_config gate both required), and
  -- honored ONLY for the retention-purgeable tables. The KEEP-forever tables
  -- (audit_logs, user_consents) are deliberately excluded so the forensic + consent
  -- record cannot be deleted even when the GUC is set.
  -- current_setting(..., true) returns NULL when the GUC is unset (missing_ok=true).
  IF current_setting('app.purge_context', true) = 'true'
     AND TG_TABLE_NAME IN (
       'system_logs', 'integration_logs', 'analytics_events', 'email_logs', 'email_events'
     ) THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    ELSE
      RETURN NEW;
    END IF;
  END IF;

  RAISE EXCEPTION 'Table % is append-only; UPDATE and DELETE are not permitted', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;


ALTER FUNCTION "public"."enforce_append_only"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."enforce_append_only"() IS 'Raise on UPDATE or DELETE so log / audit / consent tables stay immutable. Exception: when the txn-local GUC app.purge_context = ''true'' (set ONLY inside the SECURITY DEFINER service_role purge_* functions via assert_internal_role + set_config), the operation is allowed so scheduled retention purges can delete expired rows (ADR-0122).';



CREATE OR REPLACE FUNCTION "public"."get_admin_audit_logs"("p_cursor" "text" DEFAULT NULL::"text", "p_page_size" integer DEFAULT 20, "p_search" "text" DEFAULT NULL::"text", "p_user_id" "uuid" DEFAULT NULL::"uuid", "p_action" "text" DEFAULT NULL::"text", "p_entity_type" "text" DEFAULT NULL::"text", "p_date_from" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_date_to" timestamp with time zone DEFAULT NULL::timestamp with time zone) RETURNS json
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
DECLARE
  v_cursor_ts      timestamptz;
  v_cursor_id      uuid;
  v_cursor_json    json;
  v_safe_size      int;
  v_safe_search    text;
  v_unaccent_search text;
  v_is_uuid_search boolean;
  v_logs           json;
  v_row_count      int;
  v_has_more       boolean;
  v_next_cursor    text;
  v_last_ts        timestamptz;
  v_last_id        uuid;
  v_total_count    int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  v_safe_size := GREATEST(LEAST(p_page_size, 100), 1);

  v_safe_search := COALESCE(TRIM(p_search), '');
  v_safe_search := replace(replace(replace(v_safe_search, '\', '\\'), '%', '\%'), '_', '\_');
  v_unaccent_search := public.immutable_unaccent(v_safe_search);

  v_is_uuid_search := v_safe_search ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  IF p_cursor IS NULL THEN

    IF v_safe_search = '' AND p_user_id IS NULL AND p_action IS NULL
       AND p_entity_type IS NULL AND p_date_from IS NULL AND p_date_to IS NULL THEN
      SELECT reltuples::int INTO v_total_count
      FROM pg_class WHERE relname = 'audit_logs';

      IF v_total_count < 0 THEN
        -- Capped fallback: reltuples is -1 on a freshly reset/restored DB. Counting at
        -- most 10000 rows keeps this branch from full-scanning a large table. ANALYZE
        -- (run at the end of this migration) populates reltuples so the estimate path
        -- above is used on subsequent reads.
        SELECT count(*)::int INTO v_total_count
        FROM (SELECT 1 FROM public.audit_logs LIMIT 10000) capped;
      END IF;

    ELSIF v_safe_search = '' THEN
      SELECT COUNT(*)::int INTO v_total_count
      FROM public.audit_logs al
      WHERE (p_user_id IS NULL OR al.user_id = p_user_id)
        AND (p_action IS NULL OR al.action = p_action)
        AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
        AND (p_date_from IS NULL OR al.created_at >= p_date_from)
        AND (p_date_to IS NULL OR al.created_at <= p_date_to);

    ELSE
      SELECT COUNT(*)::int INTO v_total_count
      FROM (
        SELECT al.id
        FROM public.audit_logs al
        WHERE (
          public.immutable_unaccent(al.action) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(al.entity_type) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(al.entity_id) ILIKE '%' || v_unaccent_search || '%'
          OR (v_is_uuid_search AND al.id = p_search::uuid)
        )
        AND (p_user_id IS NULL OR al.user_id = p_user_id)
        AND (p_action IS NULL OR al.action = p_action)
        AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
        AND (p_date_from IS NULL OR al.created_at >= p_date_from)
        AND (p_date_to IS NULL OR al.created_at <= p_date_to)

        UNION

        SELECT al.id
        FROM public.audit_logs al
        JOIN public.profiles p ON al.user_id = p.id
        WHERE (
          public.immutable_unaccent(p.first_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.last_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.email) ILIKE '%' || v_unaccent_search || '%'
        )
        AND (p_user_id IS NULL OR al.user_id = p_user_id)
        AND (p_action IS NULL OR al.action = p_action)
        AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
        AND (p_date_from IS NULL OR al.created_at >= p_date_from)
        AND (p_date_to IS NULL OR al.created_at <= p_date_to)
      ) combined;

    END IF;

  ELSE
    v_total_count := NULL;
  END IF;

  IF p_cursor IS NOT NULL THEN
    BEGIN
      v_cursor_json := convert_from(decode(p_cursor, 'base64'), 'UTF8')::json;
      v_cursor_ts := (v_cursor_json->>'created_at')::timestamptz;
      v_cursor_id := (v_cursor_json->>'id')::uuid;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Invalid cursor'
        USING ERRCODE = '22023';
    END;
  END IF;

  SELECT
    COALESCE(json_agg(row_to_json(r)), '[]'::json),
    COALESCE(count(*)::int, 0)
  INTO v_logs, v_row_count
  FROM (
    SELECT
      al.id,
      al.user_id,
      p.first_name   AS user_first_name,
      p.last_name    AS user_last_name,
      p.email        AS user_email,
      p.avatar_url   AS user_avatar_url,
      p.updated_at   AS user_updated_at,
      al.action,
      al.entity_type,
      al.entity_id,
      al.before_data,
      al.after_data,
      al.ip_address,
      al.created_at
    FROM public.audit_logs al
    LEFT JOIN public.profiles p ON al.user_id = p.id
    WHERE
      (v_cursor_ts IS NULL OR (al.created_at, al.id) < (v_cursor_ts, v_cursor_id))
      AND (
        v_safe_search = '' OR (
          public.immutable_unaccent(al.action) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(al.entity_type) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(al.entity_id) ILIKE '%' || v_unaccent_search || '%'
          OR (v_is_uuid_search AND al.id = p_search::uuid)
          OR al.user_id IN (
            SELECT id FROM public.profiles
            WHERE public.immutable_unaccent(first_name) ILIKE '%' || v_unaccent_search || '%'
               OR public.immutable_unaccent(last_name) ILIKE '%' || v_unaccent_search || '%'
               OR public.immutable_unaccent(email) ILIKE '%' || v_unaccent_search || '%'
          )
        )
      )
      AND (p_user_id IS NULL OR al.user_id = p_user_id)
      AND (p_action IS NULL OR al.action = p_action)
      AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
      AND (p_date_from IS NULL OR al.created_at >= p_date_from)
      AND (p_date_to IS NULL OR al.created_at <= p_date_to)
    ORDER BY al.created_at DESC, al.id DESC
    LIMIT v_safe_size + 1
  ) r;

  v_has_more := v_row_count > v_safe_size;

  IF v_has_more THEN
    SELECT json_agg(row_to_json(t))
    INTO v_logs
    FROM (
      SELECT r.*
      FROM json_to_recordset(v_logs) AS r(
        id uuid,
        user_id uuid,
        user_first_name text,
        user_last_name text,
        user_email text,
        user_avatar_url text,
        user_updated_at timestamptz,
        action text,
        entity_type text,
        entity_id text,
        before_data jsonb,
        after_data jsonb,
        ip_address text,
        created_at timestamptz
      )
      LIMIT v_safe_size
    ) t;

    v_last_ts := ((v_logs->>(v_safe_size - 1))::json->>'created_at')::timestamptz;
    v_last_id := ((v_logs->>(v_safe_size - 1))::json->>'id')::uuid;

    v_next_cursor := encode(
      convert_to(
        json_build_object('created_at', v_last_ts, 'id', v_last_id)::text,
        'UTF8'
      ),
      'base64'
    );
  ELSE
    v_next_cursor := NULL;
  END IF;

  RETURN json_build_object(
    'data',        v_logs,
    'has_more',    v_has_more,
    'next_cursor', v_next_cursor,
    'total_count', v_total_count
  );
END;
$_$;


ALTER FUNCTION "public"."get_admin_audit_logs"("p_cursor" "text", "p_page_size" integer, "p_search" "text", "p_user_id" "uuid", "p_action" "text", "p_entity_type" "text", "p_date_from" timestamp with time zone, "p_date_to" timestamp with time zone) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_admin_audit_logs"("p_cursor" "text", "p_page_size" integer, "p_search" "text", "p_user_id" "uuid", "p_action" "text", "p_entity_type" "text", "p_date_from" timestamp with time zone, "p_date_to" timestamp with time zone) IS 'Cursor-paginated audit log listing for admins. Count strategy: reltuples estimate (with COUNT fallback when -1), simple COUNT for filters, UNION split for search. Data fetch uses cursor index. Includes user_updated_at from profiles (avatar cache-bust token).';



CREATE OR REPLACE FUNCTION "public"."get_admin_users"("p_page" integer DEFAULT 1, "p_page_size" integer DEFAULT 20, "p_search" "text" DEFAULT ''::"text", "p_role" "text" DEFAULT NULL::"text", "p_status" "text" DEFAULT NULL::"text", "p_sort_by" "text" DEFAULT 'created_at'::"text", "p_sort_dir" "text" DEFAULT 'desc'::"text") RETURNS json
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
DECLARE
  v_safe_search      text;
  v_unaccent_search  text;
  v_is_uuid_search   boolean;
  v_total            bigint;
  v_users            json;
  v_max_page         int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  IF p_role IS NOT NULL AND p_role NOT IN ('admin', 'standard') THEN
    RAISE EXCEPTION 'Invalid role filter: %. Allowed: admin, standard', p_role
      USING ERRCODE = '22023';
  END IF;

  IF p_status IS NOT NULL AND p_status NOT IN ('active', 'deactivated') THEN
    RAISE EXCEPTION 'Invalid status filter: %. Allowed: active, deactivated', p_status
      USING ERRCODE = '22023';
  END IF;

  IF p_sort_by NOT IN ('created_at', 'first_name', 'last_name', 'email', 'app_role', 'is_active') THEN
    p_sort_by := 'created_at';
  END IF;

  IF p_sort_dir NOT IN ('asc', 'desc') THEN
    p_sort_dir := 'desc';
  END IF;

  p_page      := GREATEST(p_page, 1);
  p_page_size := GREATEST(LEAST(p_page_size, 100), 1);

  v_safe_search := TRIM(COALESCE(p_search, ''));
  v_safe_search := replace(replace(replace(v_safe_search, '\', '\\'), '%', '\%'), '_', '\_');

  v_unaccent_search := public.immutable_unaccent(v_safe_search);

  v_is_uuid_search := v_safe_search ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  SELECT
    COALESCE(json_agg(row_to_json(u)), '[]'::json),
    COALESCE(max(u.total_count), 0)
  INTO v_users, v_total
  FROM (
    SELECT
      p.id,
      p.email,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.app_role,
      p.org_role,
      p.is_active,
      p.created_at,
      p.updated_at,
      p.deactivated_at,
      au.last_sign_in_at,
      ua.last_active_at,
      COUNT(*) OVER() AS total_count
    FROM public.profiles p
    -- SECURITY: only au.last_sign_in_at may be projected from auth.users.
    -- Adding any other column from auth.users requires explicit security
    -- review (encrypted_password, raw_user_meta_data, phone,
    -- email_change_token_*, recovery_token, confirmation_token are
    -- forbidden). is_admin() guard above is necessary but not sufficient.
    LEFT JOIN auth.users au ON au.id = p.id
    LEFT JOIN public.user_activity ua ON ua.user_id = p.id
    WHERE p.deleted_at IS NULL
      AND (
        v_safe_search = '' OR (
          public.immutable_unaccent(p.first_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.last_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.email) ILIKE '%' || v_unaccent_search || '%'
          OR (v_is_uuid_search AND p.id = p_search::uuid)
        )
      )
      AND (p_role IS NULL OR p.app_role = p_role)
      AND (
        p_status IS NULL
        OR (p_status = 'active' AND p.is_active = true)
        OR (p_status = 'deactivated' AND p.is_active = false)
      )
    ORDER BY
      CASE WHEN p_sort_dir = 'asc' THEN
        CASE p_sort_by WHEN 'created_at' THEN p.created_at END
      END ASC NULLS LAST,
      CASE WHEN p_sort_dir = 'asc' THEN
        CASE p_sort_by
          WHEN 'first_name' THEN p.first_name
          WHEN 'last_name'  THEN p.last_name
          WHEN 'email'      THEN p.email
          WHEN 'app_role'   THEN p.app_role
        END
      END ASC NULLS LAST,
      CASE WHEN p_sort_dir = 'asc' THEN
        CASE p_sort_by WHEN 'is_active' THEN p.is_active END
      END ASC NULLS LAST,
      CASE WHEN p_sort_dir = 'desc' THEN
        CASE p_sort_by WHEN 'created_at' THEN p.created_at END
      END DESC NULLS LAST,
      CASE WHEN p_sort_dir = 'desc' THEN
        CASE p_sort_by
          WHEN 'first_name' THEN p.first_name
          WHEN 'last_name'  THEN p.last_name
          WHEN 'email'      THEN p.email
          WHEN 'app_role'   THEN p.app_role
        END
      END DESC NULLS LAST,
      CASE WHEN p_sort_dir = 'desc' THEN
        CASE p_sort_by WHEN 'is_active' THEN p.is_active END
      END DESC NULLS LAST,
      p.id
    LIMIT p_page_size
    OFFSET (p_page - 1) * p_page_size
  ) u;

  v_max_page := GREATEST(CEIL(v_total::numeric / p_page_size), 1)::int;

  RETURN json_build_object(
    'data',        v_users,
    'total',       v_total,
    'page',        LEAST(p_page, v_max_page),
    'page_size',   p_page_size,
    'total_pages', v_max_page
  );
END;
$_$;


ALTER FUNCTION "public"."get_admin_users"("p_page" integer, "p_page_size" integer, "p_search" "text", "p_role" "text", "p_status" "text", "p_sort_by" "text", "p_sort_dir" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_admin_users"("p_page" integer, "p_page_size" integer, "p_search" "text", "p_role" "text", "p_status" "text", "p_sort_by" "text", "p_sort_dir" "text") IS 'Paginated, sortable user listing for app admins. Accent-insensitive, UUID-aware search via immutable_unaccent() on GIN-indexed columns. Includes last_sign_in_at (auth.users), last_active_at (user_activity), and updated_at (profiles, used as avatar cache-bust token). Response: {data, total, page, page_size, total_pages}.';



CREATE OR REPLACE FUNCTION "public"."get_alert_email"() RETURNS "text"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT NULLIF(value #>> '{}', '')
  FROM public.app_settings
  WHERE key = 'alert_email'
    AND deleted_at IS NULL
  LIMIT 1;
$$;


ALTER FUNCTION "public"."get_alert_email"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_alert_email"() IS 'Returns the current internal alert recipient from app_settings.alert_email. NULL = alerts disabled. service_role only.';



CREATE OR REPLACE FUNCTION "public"."get_all_legal_pages"() RETURNS json
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_uid      uuid;
  v_app_role text;
  v_result   json;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  SELECT app_role INTO v_app_role
    FROM public.profiles
   WHERE id = v_uid
     AND deleted_at IS NULL
     AND is_active = true;

  IF v_app_role IS NULL THEN
    RAISE EXCEPTION 'Account not found or deactivated'
      USING ERRCODE = '28000';
  END IF;

  IF v_app_role <> 'admin' THEN
    RAISE EXCEPTION 'Only admins can view all legal pages'
      USING ERRCODE = '42501';
  END IF;

  SELECT json_agg(
    json_build_object(
      'slug',            lp.slug,
      'title',           lp.title,
      'content_html',    lp.content_html,
      'is_published',    lp.is_published,
      'published_at',    lp.published_at,
      'updated_at',      lp.updated_at,
      'updated_by',      lp.updated_by,
      'updated_by_name', CASE
        WHEN lp.updated_by IS NULL THEN NULL::text
        ELSE COALESCE(
          (
            SELECT COALESCE(
              NULLIF(trim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
              pr.email
            )
            FROM public.profiles pr
            WHERE pr.id = lp.updated_by
              AND pr.deleted_at IS NULL
            LIMIT 1
          ),
          'Unknown user'
        )
      END
    ) ORDER BY lp.slug
  ) INTO v_result
  FROM public.legal_pages lp
  WHERE lp.deleted_at IS NULL;

  RETURN COALESCE(v_result, '[]'::json);
END;
$$;


ALTER FUNCTION "public"."get_all_legal_pages"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_all_legal_pages"() IS 'Return all non-deleted legal pages (including unpublished). Admin-only. Includes updated_by_name from profiles.';



CREATE OR REPLACE FUNCTION "public"."get_app_settings"() RETURNS TABLE("key" "text", "value" "jsonb", "description" "text", "value_type" "text", "is_public" boolean)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
  SELECT a.key, a.value, a.description, a.value_type, a.is_public
  FROM public.app_settings a
  WHERE a.deleted_at IS NULL
  ORDER BY a.key;
$$;


ALTER FUNCTION "public"."get_app_settings"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_app_settings"() IS 'Returns all global app settings with explicit columns (no audit fields).';



CREATE OR REPLACE FUNCTION "public"."get_email_delivery_status"("p_email_id" "text") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_status text;
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  SELECT e.event_type INTO v_status
  FROM public.email_events e
  WHERE e.email_id = p_email_id
  ORDER BY (CASE e.event_type
    WHEN 'complained'        THEN 6
    WHEN 'bounced'           THEN 5
    WHEN 'opened'            THEN 4
    WHEN 'clicked'           THEN 3
    WHEN 'delivered'         THEN 2
    WHEN 'delivery_delayed'  THEN 1
    WHEN 'sent'              THEN 0
    ELSE -1
  END) DESC
  LIMIT 1;

  RETURN v_status;
END;
$$;


ALTER FUNCTION "public"."get_email_delivery_status"("p_email_id" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_email_delivery_status"("p_email_id" "text") IS 'Derives the current delivery status for an email_id from public.email_events by event-type PRECEDENCE (not arrival order), so out-of-order webhook delivery is safe: a late bounce still outranks an earlier-recorded delivered. Precedence (highest wins): complained > bounced > opened > clicked > delivered > delivery_delayed > sent. Returns the highest-precedence event present, or NULL if none. Replaces a mutable status column because email_logs is append-only. SECURITY DEFINER + assert_internal_role gate; service_role-only EXECUTE (anon + authenticated revoked by 20260531032538_anon_grant_least_privilege).';



CREATE OR REPLACE FUNCTION "public"."get_legal_page"("p_slug" "text") RETURNS json
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_result json;
BEGIN
  SELECT json_build_object(
    'slug',         lp.slug,
    'title',        lp.title,
    'content_html', lp.content_html,
    'updated_at',   lp.updated_at
  ) INTO v_result
  FROM public.legal_pages lp
  WHERE lp.slug = p_slug
    AND lp.is_published = true
    AND lp.deleted_at IS NULL;

  RETURN v_result;
END;
$$;


ALTER FUNCTION "public"."get_legal_page"("p_slug" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_legal_page"("p_slug" "text") IS 'Return a single published legal page by slug. Public access.';



CREATE OR REPLACE FUNCTION "public"."get_my_notifications"("p_page" integer DEFAULT 1, "p_page_size" integer DEFAULT 20) RETURNS json
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_user_id     uuid;
  v_offset      int;
  v_total       bigint;
  v_total_pages int;
  v_rows        json;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  p_page      := GREATEST(1, p_page);
  p_page_size := GREATEST(1, LEAST(100, p_page_size));
  v_offset    := (p_page - 1) * p_page_size;

  SELECT count(*)
    INTO v_total
    FROM public.notifications
   WHERE user_id = v_user_id;

  v_total_pages := GREATEST(1, ceil(v_total::numeric / p_page_size)::int);

  SELECT coalesce(
    json_agg(row_to_json(t) ORDER BY t.created_at DESC),
    '[]'::json
  )
  INTO v_rows
  FROM (
    SELECT id,
           title,
           body,
           type,
           is_read,
           read_at,
           metadata,
           created_at
      FROM public.notifications
     WHERE user_id = v_user_id
     ORDER BY created_at DESC
     LIMIT p_page_size
    OFFSET v_offset
  ) t;

  -- Flat envelope — hook reads data/total/page/page_size/total_pages as top-level keys.
  RETURN json_build_object(
    'data',        v_rows,
    'total',       v_total,
    'page',        p_page,
    'page_size',   p_page_size,
    'total_pages', v_total_pages
  );
END;
$$;


ALTER FUNCTION "public"."get_my_notifications"("p_page" integer, "p_page_size" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_my_notifications"("p_page" integer, "p_page_size" integer) IS 'Paginated notification inbox. Flat envelope {data,total,page,page_size,total_pages}. Consumer: packages/hooks/src/use-notifications.ts';



CREATE OR REPLACE FUNCTION "public"."get_my_organization_id"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT organization_id
  FROM public.profiles
  WHERE id = (SELECT auth.uid())
    AND deleted_at IS NULL
    AND deactivated_at IS NULL
$$;


ALTER FUNCTION "public"."get_my_organization_id"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_my_organization_id"() IS 'Returns organization_id for the current authenticated user. Used in RLS policies for org isolation.';



CREATE OR REPLACE FUNCTION "public"."get_my_profile"() RETURNS json
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_result json;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  SELECT json_build_object(
    'id',                      p.id,
    'organization_id',         p.organization_id,
    'organization_name',       o.name,
    'email',                   p.email,
    'first_name',              p.first_name,
    'last_name',               p.last_name,
    'avatar_url',              p.avatar_url,
    'timezone',                p.timezone,
    'theme_preference',        p.theme_preference,
    'app_role',                p.app_role,
    'is_active',               p.is_active,
    'deactivated_at',          p.deactivated_at,
    'created_at',              p.created_at,
    'updated_at',              p.updated_at,
    'org_role',                p.org_role
  ) INTO v_result
  FROM public.profiles p
  LEFT JOIN public.organizations o ON o.id = p.organization_id AND o.deleted_at IS NULL
  WHERE p.id = (SELECT auth.uid())
    AND p.deleted_at IS NULL;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;


ALTER FUNCTION "public"."get_my_profile"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_my_profile"() IS 'Returns current user profile with organization name, app_role, and org_role.';



CREATE OR REPLACE FUNCTION "public"."get_notification_flag"("p_key" "text") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_value jsonb;
BEGIN
  -- No is_admin() check: this RPC is service_role only via GRANTs below.
  -- Returns true (fail-open) if flag does not exist, so a missing seed never
  -- silently disables emails. Logged via the edge function's email_logs.

  SELECT value
    INTO v_value
    FROM public.app_settings
   WHERE key = p_key
     AND deleted_at IS NULL;

  IF v_value IS NULL THEN
    RETURN true;
  END IF;

  IF jsonb_typeof(v_value) <> 'boolean' THEN
    RAISE WARNING 'Notification flag % is not boolean (got %); defaulting to true',
      p_key, jsonb_typeof(v_value);
    RETURN true;
  END IF;

  -- jsonb -> boolean direct via #>> '{}' (Postgres has no jsonb::boolean cast).
  RETURN (v_value #>> '{}')::boolean;
END;
$$;


ALTER FUNCTION "public"."get_notification_flag"("p_key" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_notification_flag"("p_key" "text") IS 'Returns boolean flag for a single notification key. Fail-open: returns true on missing key OR non-boolean value (logged via RAISE WARNING). service_role only (called by send-email edge function).';



CREATE OR REPLACE FUNCTION "public"."get_notification_flags"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_object_agg(key, value)
    INTO v_result
    FROM public.app_settings
   WHERE deleted_at IS NULL
     AND key LIKE 'email\_%' ESCAPE '\';

  RETURN COALESCE(v_result, '{}'::jsonb);
END;
$$;


ALTER FUNCTION "public"."get_notification_flags"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_notification_flags"() IS 'Returns all email gating flags as {key: value}. Admin only. Consumer: lib/hooks/use-notification-flags.ts';



CREATE OR REPLACE FUNCTION "public"."get_organization_members"("p_org_id" "uuid", "p_page" integer DEFAULT 1, "p_page_size" integer DEFAULT 20, "p_search" "text" DEFAULT ''::"text") RETURNS json
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_total       bigint;
  v_members     json;
  v_max_page    int;
  v_safe_search text;
BEGIN
  -- Defense-in-depth: caller must belong to the target org
  IF (SELECT public.get_my_organization_id()) IS DISTINCT FROM p_org_id THEN
    RAISE EXCEPTION 'Not a member of this organization'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Org admin access required'
      USING ERRCODE = '42501';
  END IF;

  p_page      := GREATEST(p_page, 1);
  p_page_size := GREATEST(LEAST(p_page_size, 100), 1);

  v_safe_search := TRIM(p_search);
  v_safe_search := replace(replace(replace(v_safe_search, '\', '\\'), '%', '\%'), '_', '\_');

  -- Single query with COUNT(*) OVER() for total count
  SELECT
    COALESCE(json_agg(row_to_json(m) ORDER BY m.email), '[]'::json),
    COALESCE(max(m.total_count), 0)
  INTO v_members, v_total
  FROM (
    SELECT
      pr.id,
      pr.email,
      pr.first_name,
      pr.last_name,
      pr.avatar_url,
      pr.is_active,
      pr.created_at,
      pr.org_role,
      COUNT(*) OVER() AS total_count
    FROM public.profiles pr
    WHERE pr.organization_id = p_org_id
      AND pr.deleted_at IS NULL
      AND pr.deactivated_at IS NULL
      AND (
        v_safe_search = '' OR (
          pr.first_name ILIKE '%' || v_safe_search || '%'
          OR pr.last_name ILIKE '%' || v_safe_search || '%'
          OR pr.email ILIKE '%' || v_safe_search || '%'
        )
      )
    ORDER BY pr.email
    LIMIT p_page_size OFFSET (p_page - 1) * p_page_size
  ) m;

  -- Calculate max page (1 when total is 0 for stable empty first page)
  v_max_page := GREATEST(CEIL(v_total::numeric / p_page_size), 1)::int;

  RETURN json_build_object(
    'data',        v_members,
    'total',       v_total,
    'page',        LEAST(p_page, v_max_page),
    'page_size',   p_page_size,
    'total_pages', v_max_page
  );
END;
$$;


ALTER FUNCTION "public"."get_organization_members"("p_org_id" "uuid", "p_page" integer, "p_page_size" integer, "p_search" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_organization_members"("p_org_id" "uuid", "p_page" integer, "p_page_size" integer, "p_search" "text") IS 'Paginated org member listing. Response envelope: {data, total, page, page_size, total_pages}.';



CREATE OR REPLACE FUNCTION "public"."get_public_app_settings"() RETURNS TABLE("key" "text", "value" "jsonb", "description" "text", "value_type" "text", "is_public" boolean)
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
  SELECT a.key, a.value, a.description, a.value_type, a.is_public
  FROM public.app_settings a
  WHERE a.is_public = true
    AND a.deleted_at IS NULL
  ORDER BY a.key;
$$;


ALTER FUNCTION "public"."get_public_app_settings"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_public_app_settings"() IS 'Returns public app settings with explicit columns. Anonymous-safe.';



CREATE OR REPLACE FUNCTION "public"."get_push_tokens_for_users"("p_user_ids" "uuid"[]) RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_result json;
BEGIN
  PERFORM public.assert_internal_role();

  SELECT json_agg(json_build_object(
    'user_id', pt.user_id,
    'token',   pt.token,
    'platform', pt.platform
  ))
  INTO v_result
  FROM public.push_tokens pt
  WHERE pt.user_id = ANY(p_user_ids);

  RETURN COALESCE(v_result, '[]'::json);
END;
$$;


ALTER FUNCTION "public"."get_push_tokens_for_users"("p_user_ids" "uuid"[]) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_push_tokens_for_users"("p_user_ids" "uuid"[]) IS 'Fetch push tokens for given user IDs. Internal: service_role only (Edge Functions). Role gate via public.assert_internal_role() (strict mode, fails closed on NULL/none).';



CREATE OR REPLACE FUNCTION "public"."get_security_definer_grants"() RETURNS TABLE("function_name" "text", "grantee" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT
    p.proname::text  AS function_name,
    r.rolname::text  AS grantee
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  CROSS JOIN pg_roles r
  WHERE n.nspname = 'public'
    AND p.prosecdef = true
    AND r.rolname IN ('anon', 'authenticated')
    AND has_function_privilege(r.rolname, p.oid, 'EXECUTE')
  ORDER BY p.proname, r.rolname;
$$;


ALTER FUNCTION "public"."get_security_definer_grants"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_security_definer_grants"() IS 'Security audit: returns anon/authenticated EXECUTE grants on SECURITY DEFINER functions in public schema. Consumer: apps/web/tests/unit/security/security-definer-grants.test.ts';



CREATE OR REPLACE FUNCTION "public"."get_unread_notification_count"() RETURNS bigint
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_user_id uuid;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RETURN 0;
  END IF;

  RETURN (
    SELECT count(*)
      FROM public.notifications
     WHERE user_id = v_user_id
       AND is_read = false
  );
END;
$$;


ALTER FUNCTION "public"."get_unread_notification_count"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_unread_notification_count"() IS 'Scalar bigint unread count for calling user. Consumer: packages/hooks/src/use-notifications.ts';



CREATE OR REPLACE FUNCTION "public"."has_welcome_email"("p_user_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  RETURN EXISTS (
    SELECT 1
    FROM public.email_logs
    WHERE user_id = p_user_id
      AND template = 'welcome'
  );
END;
$$;


ALTER FUNCTION "public"."has_welcome_email"("p_user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."has_welcome_email"("p_user_id" "uuid") IS 'Pre-check for welcome email idempotency: true if a welcome email was already logged for this user. The Route Handler calls this before sending to avoid a duplicate send on the common sequential double-fire; the partial unique index + 23505 catch handles the rare concurrent race post-send.';



CREATE OR REPLACE FUNCTION "public"."immutable_unaccent"("text") RETURNS "text"
    LANGUAGE "sql" IMMUTABLE STRICT PARALLEL SAFE
    SET "search_path" TO 'extensions'
    AS $_$ SELECT extensions.unaccent($1) $_$;


ALTER FUNCTION "public"."immutable_unaccent"("text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."immutable_unaccent"("text") IS 'Immutable wrapper around unaccent() for use in GIN index expressions. Strips diacritics: é→e, ñ→n, ü→u. Returns NULL for NULL input (STRICT).';



CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT COALESCE(
    (SELECT app_role = 'admin'
     FROM public.profiles
     WHERE id = (SELECT auth.uid())
       AND deleted_at IS NULL
       AND deactivated_at IS NULL),
    false
  )
$$;


ALTER FUNCTION "public"."is_admin"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."is_admin"() IS 'Returns true if current user has app-level admin role. Used in RLS policies for admin-only operations.';



CREATE OR REPLACE FUNCTION "public"."is_last_active_admin"("p_user_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_admin_count int;
BEGIN
  -- Only relevant if the target user is an admin
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id AND app_role = 'admin' AND deleted_at IS NULL
  ) THEN
    RETURN false;
  END IF;

  -- Lock active admin rows to prevent TOCTOU race, then count
  PERFORM id FROM public.profiles
  WHERE app_role = 'admin'
    AND is_active = true
    AND deleted_at IS NULL
  FOR UPDATE;

  SELECT count(*) INTO v_admin_count
  FROM public.profiles
  WHERE app_role = 'admin'
    AND is_active = true
    AND deleted_at IS NULL;

  RETURN v_admin_count <= 1;
END;
$$;


ALTER FUNCTION "public"."is_last_active_admin"("p_user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."is_last_active_admin"("p_user_id" "uuid") IS 'Returns true if the given user is an admin and is the last active admin. Uses FOR UPDATE to prevent TOCTOU race.';



CREATE OR REPLACE FUNCTION "public"."is_org_admin"("p_org_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND organization_id = p_org_id
      AND org_role IN ('admin', 'owner')
      AND deleted_at IS NULL
      AND deactivated_at IS NULL
  )
$$;


ALTER FUNCTION "public"."is_org_admin"("p_org_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."is_org_admin"("p_org_id" "uuid") IS 'Returns true if current user has admin or owner org-level role in the given organization.';



CREATE OR REPLACE FUNCTION "public"."is_valid_entity_type"("p_value" "text") RETURNS boolean
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
  SELECT p_value IN (
    'general', 'documents', 'invoices', 'receipts', 'avatars', 'attachments'
  );
$$;


ALTER FUNCTION "public"."is_valid_entity_type"("p_value" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."is_valid_entity_type"("p_value" "text") IS 'Boilerplate allowlist for user_files.entity_type. Forks extend or replace this single function instead of tracking multiple inline IN-lists. NULL-in returns NULL; callers must handle NULL semantics explicitly.';



CREATE OR REPLACE FUNCTION "public"."log_analytics_event"("p_user_id" "uuid" DEFAULT NULL::"uuid", "p_event_name" "text" DEFAULT NULL::"text", "p_properties" "jsonb" DEFAULT NULL::"jsonb", "p_session_id" "text" DEFAULT NULL::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  -- Defense-in-depth role gate. Mirrors log_event pattern. p_allow_direct => true
  -- so seeds work; runtime callers must be service_role (Edge Functions).
  PERFORM public.assert_internal_role(p_allow_direct => true);

  IF p_event_name IS NULL OR length(p_event_name) > 200 THEN
    RAISE EXCEPTION 'p_event_name must be 1..200 chars (NULL rejected)'
      USING ERRCODE = '22023';
  END IF;

  -- 64KB payload cap matches log_event:p_context exactly. Without it, an
  -- attacker (if grants ever regress) can spam 1MB rows.
  IF p_properties IS NOT NULL AND pg_column_size(p_properties) > 65536 THEN
    RAISE EXCEPTION 'p_properties exceeds 64KB cap'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.analytics_events (user_id, event_name, properties, session_id)
  VALUES (p_user_id, p_event_name, p_properties, p_session_id);
END;
$$;


ALTER FUNCTION "public"."log_analytics_event"("p_user_id" "uuid", "p_event_name" "text", "p_properties" "jsonb", "p_session_id" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."log_analytics_event"("p_user_id" "uuid", "p_event_name" "text", "p_properties" "jsonb", "p_session_id" "text") IS 'Inserts an analytics event. service_role only via assert_internal_role + REVOKE from anon/authenticated. Caps event_name at 200 chars (identifier, not free text) and properties at 64KB (matches log_event). Standard: supabase/security-definer-trigger-bypass.';



CREATE OR REPLACE FUNCTION "public"."log_audit_event"("p_user_id" "uuid", "p_action" "text", "p_entity_type" "text" DEFAULT NULL::"text", "p_entity_id" "text" DEFAULT NULL::"text", "p_before_data" "jsonb" DEFAULT NULL::"jsonb", "p_after_data" "jsonb" DEFAULT NULL::"jsonb", "p_ip_address" "text" DEFAULT NULL::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  -- Canonical role gate: accepts service_role, supabase_admin, postgres, and
  -- 'none' (direct psql in seeds/migrations). Rejects NULL (anonymous callers).
  -- Replaces inline check that had a NULL bypass (IS NOT NULL AND NOT IN ...).
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data, ip_address)
  VALUES (p_user_id, p_action, p_entity_type, p_entity_id, p_before_data, p_after_data, p_ip_address);
END;
$$;


ALTER FUNCTION "public"."log_audit_event"("p_user_id" "uuid", "p_action" "text", "p_entity_type" "text", "p_entity_id" "text", "p_before_data" "jsonb", "p_after_data" "jsonb", "p_ip_address" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."log_audit_event"("p_user_id" "uuid", "p_action" "text", "p_entity_type" "text", "p_entity_id" "text", "p_before_data" "jsonb", "p_after_data" "jsonb", "p_ip_address" "text") IS 'Inserts an audit log entry. SECURITY DEFINER bypasses RLS. Role gate via public.assert_internal_role(p_allow_direct => true): rejects NULL/anonymous callers; allows seed/migration contexts.';



CREATE OR REPLACE FUNCTION "public"."log_email"("p_to_email" "text", "p_subject" "text", "p_template" "text", "p_provider_id" "text" DEFAULT NULL::"text", "p_status" "text" DEFAULT 'sent'::"text", "p_error_message" "text" DEFAULT NULL::"text", "p_metadata" "jsonb" DEFAULT '{}'::"jsonb", "p_user_id" "uuid" DEFAULT NULL::"uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.email_logs (to_email, subject, template, provider_id, status, error_message, metadata, user_id)
  VALUES (p_to_email, p_subject, p_template, p_provider_id, p_status, p_error_message, p_metadata, p_user_id);
END;
$$;


ALTER FUNCTION "public"."log_email"("p_to_email" "text", "p_subject" "text", "p_template" "text", "p_provider_id" "text", "p_status" "text", "p_error_message" "text", "p_metadata" "jsonb", "p_user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."log_email"("p_to_email" "text", "p_subject" "text", "p_template" "text", "p_provider_id" "text", "p_status" "text", "p_error_message" "text", "p_metadata" "jsonb", "p_user_id" "uuid") IS 'Inserts an email log entry. SECURITY DEFINER bypasses RLS. Role gate via public.assert_internal_role(p_allow_direct => true). p_user_id (trailing, optional) links the email to a user. For welcome emails the partial unique index email_logs_welcome_per_user makes a duplicate insert raise 23505, which the caller catches as "already sent".';



CREATE OR REPLACE FUNCTION "public"."log_event"("p_level" "text", "p_source" "text", "p_message" "text", "p_context" "jsonb" DEFAULT '{}'::"jsonb") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  IF p_level NOT IN ('info', 'warn', 'error', 'debug') THEN
    RAISE EXCEPTION 'Invalid log level: %', p_level
      USING ERRCODE = '22023';
  END IF;

  IF p_source IS NULL OR TRIM(p_source) = '' THEN
    RAISE EXCEPTION 'source is required'
      USING ERRCODE = '22023';
  END IF;

  IF p_message IS NULL OR TRIM(p_message) = '' THEN
    RAISE EXCEPTION 'message is required'
      USING ERRCODE = '22023';
  END IF;

  IF length(p_message) > 4096 THEN
    p_message := left(p_message, 4096);
  END IF;

  IF pg_column_size(p_context) > 65536 THEN
    RAISE EXCEPTION 'context payload exceeds 64KB limit'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.system_logs (level, source, message, context)
  VALUES (p_level, p_source, p_message, p_context);
END;
$$;


ALTER FUNCTION "public"."log_event"("p_level" "text", "p_source" "text", "p_message" "text", "p_context" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."log_event"("p_level" "text", "p_source" "text", "p_message" "text", "p_context" "jsonb") IS 'Inserts a structured log entry. SECURITY DEFINER bypasses RLS. Sources: edge-function, rpc, trigger, server-action, seed/migration. Role gate via public.assert_internal_role(p_allow_direct => true) so seed.sql + migrations (role=none) can log.';



CREATE OR REPLACE FUNCTION "public"."log_integration_event"("p_service" "text", "p_direction" "text", "p_status_code" integer DEFAULT NULL::integer, "p_request_summary" "text" DEFAULT NULL::"text", "p_response_summary" "text" DEFAULT NULL::"text", "p_duration_ms" integer DEFAULT NULL::integer) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.integration_logs (service, direction, status_code, request_summary, response_summary, duration_ms)
  VALUES (p_service, p_direction, p_status_code, p_request_summary, p_response_summary, p_duration_ms);
END;
$$;


ALTER FUNCTION "public"."log_integration_event"("p_service" "text", "p_direction" "text", "p_status_code" integer, "p_request_summary" "text", "p_response_summary" "text", "p_duration_ms" integer) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."log_integration_event"("p_service" "text", "p_direction" "text", "p_status_code" integer, "p_request_summary" "text", "p_response_summary" "text", "p_duration_ms" integer) IS 'Inserts an integration log entry. SECURITY DEFINER bypasses RLS. Role gate via public.assert_internal_role(p_allow_direct => true).';



CREATE OR REPLACE FUNCTION "public"."mark_all_notifications_read"() RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_user_id   uuid;
  v_row_count int;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  UPDATE public.notifications
     SET is_read  = true,
         read_at  = now()
   WHERE user_id  = v_user_id
     AND is_read  = false;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;

  RETURN json_build_object(
    'data',  json_build_object('updated', v_row_count),
    'error', null
  );
END;
$$;


ALTER FUNCTION "public"."mark_all_notifications_read"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."mark_all_notifications_read"() IS 'Bulk mark all unread notifications read. Consumer: packages/hooks/src/use-notifications.ts';



CREATE OR REPLACE FUNCTION "public"."mark_notification_read"("p_notification_id" bigint) RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_user_id uuid;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  UPDATE public.notifications
     SET is_read  = true,
         read_at  = now()
   WHERE id       = p_notification_id
     AND user_id  = v_user_id
     AND is_read  = false;
  -- Idempotent: no error if already read or owned by another user
  -- (not leaking existence of other users' rows via error message)

  RETURN json_build_object(
    'data',  json_build_object('id', p_notification_id),
    'error', null
  );
END;
$$;


ALTER FUNCTION "public"."mark_notification_read"("p_notification_id" bigint) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."mark_notification_read"("p_notification_id" bigint) IS 'Mark a single notification as read. Owner-bound, idempotent. Consumer: packages/hooks/src/use-notifications.ts';



CREATE OR REPLACE FUNCTION "public"."protect_profile_fields"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_allowed text[] := COALESCE(
    pg_catalog.string_to_array(
      NULLIF(pg_catalog.current_setting('app.bypass_columns', true), ''),
      ','
    ),
    '{}'::text[]
  );
BEGIN
  -- service_role retains unconditional bypass (direct DB access, seed scripts).
  IF pg_catalog.current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  -- Per-column gate. Each protected field only raises if changed AND not
  -- declared in app.bypass_columns by the calling RPC. This eliminates the
  -- "one toggle opens everything" class of bug.
  IF NEW.email IS DISTINCT FROM OLD.email
     AND NOT ('email' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change email via direct update'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.app_role IS DISTINCT FROM OLD.app_role
     AND NOT ('app_role' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change app_role'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.org_role IS DISTINCT FROM OLD.org_role
     AND NOT ('org_role' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change org_role'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
     AND NOT ('organization_id' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change organization_id'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.is_active IS DISTINCT FROM OLD.is_active
     AND NOT ('is_active' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change is_active'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deactivated_at IS DISTINCT FROM OLD.deactivated_at
     AND NOT ('deactivated_at' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deactivated_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deactivated_by IS DISTINCT FROM OLD.deactivated_by
     AND NOT ('deactivated_by' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deactivated_by'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     AND NOT ('deleted_at' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deleted_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.deleted_by IS DISTINCT FROM OLD.deleted_by
     AND NOT ('deleted_by' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change deleted_by'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at
     AND NOT ('created_at' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change created_at'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.created_by IS DISTINCT FROM OLD.created_by
     AND NOT ('created_by' = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Cannot change created_by'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."protect_profile_fields"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."protect_profile_fields"() IS 'Prevents non-service-role callers from modifying protected fields on profiles. Bypass via app.bypass_columns GUC (comma-separated column allowlist), set by individual RPCs for the narrow scope they need (per agent-os/standards/supabase/security-definer-trigger-bypass). MAINTAINER CONTRACT: when adding a new protected column to public.profiles, add an IF block here AND update every RPC that mutates it to declare the column in app.bypass_columns. Skipping the first silently exposes the column; skipping the second breaks the RPC with 42501.';



CREATE OR REPLACE FUNCTION "public"."purge_analytics_events"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.analytics_events WHERE created_at < now() - interval '180 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;


ALTER FUNCTION "public"."purge_analytics_events"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."purge_analytics_events"() IS 'Retention purge: deletes analytics_events rows older than 180 days (ADR-0122). SECURITY DEFINER + assert_internal_role gate + app.purge_context GUC bypass. service_role-only. Returns row count deleted.';



CREATE OR REPLACE FUNCTION "public"."purge_email_events"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.email_events WHERE created_at < now() - interval '180 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;


ALTER FUNCTION "public"."purge_email_events"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."purge_email_events"() IS 'Retention purge: deletes email_events rows older than 180 days (ADR-0122). SECURITY DEFINER + assert_internal_role gate + app.purge_context GUC bypass. service_role-only. Returns row count deleted.';



CREATE OR REPLACE FUNCTION "public"."purge_email_logs"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.email_logs WHERE created_at < now() - interval '180 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;


ALTER FUNCTION "public"."purge_email_logs"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."purge_email_logs"() IS 'Retention purge: deletes email_logs rows older than 180 days (ADR-0122). SECURITY DEFINER + assert_internal_role gate + app.purge_context GUC bypass. service_role-only. Returns row count deleted.';



CREATE OR REPLACE FUNCTION "public"."purge_integration_logs"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.integration_logs WHERE created_at < now() - interval '90 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;


ALTER FUNCTION "public"."purge_integration_logs"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."purge_integration_logs"() IS 'Retention purge: deletes integration_logs rows older than 90 days (ADR-0122). SECURITY DEFINER + assert_internal_role gate + app.purge_context GUC bypass. service_role-only. Returns row count deleted.';



CREATE OR REPLACE FUNCTION "public"."purge_system_logs"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_deleted integer;
BEGIN
  PERFORM public.assert_internal_role(true);
  PERFORM set_config('app.purge_context', 'true', true);
  DELETE FROM public.system_logs WHERE created_at < now() - interval '90 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;


ALTER FUNCTION "public"."purge_system_logs"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."purge_system_logs"() IS 'Retention purge: deletes system_logs rows older than 90 days (ADR-0122). SECURITY DEFINER + assert_internal_role gate + app.purge_context GUC bypass. service_role-only. Returns row count deleted. Safe to call directly in local dev.';



CREATE OR REPLACE FUNCTION "public"."reactivate_user"("p_user_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_current_state record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  SELECT id, is_active
  INTO v_current_state
  FROM public.profiles
  WHERE id = p_user_id
    AND deleted_at IS NULL;

  IF v_current_state.id IS NULL THEN
    RAISE EXCEPTION 'User not found'
      USING ERRCODE = '42501';
  END IF;

  IF v_current_state.is_active = true THEN
    RETURN jsonb_build_object('status', 'no_change', 'user_id', p_user_id);
  END IF;

  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = true,
      deactivated_at  = NULL,
      deactivated_by  = NULL,
      updated_by      = (SELECT auth.uid())
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;


ALTER FUNCTION "public"."reactivate_user"("p_user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."reactivate_user"("p_user_id" "uuid") IS 'Admin reactivates a deactivated user. Idempotent. Narrow bypass for is_active,deactivated_at,deactivated_by per security-definer-trigger-bypass standard.';



CREATE OR REPLACE FUNCTION "public"."record_consent"("p_document_type" "text", "p_document_version" "text", "p_ip_address" "inet" DEFAULT NULL::"inet", "p_user_agent" "text" DEFAULT NULL::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  -- Validate authentication
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  -- Validate document_type
  IF p_document_type NOT IN ('terms_of_service', 'privacy_policy') THEN
    RAISE EXCEPTION 'Invalid document_type: must be terms_of_service or privacy_policy'
      USING ERRCODE = '22023';
  END IF;

  -- Validate document_version is not empty
  IF p_document_version IS NULL OR length(trim(p_document_version)) = 0 THEN
    RAISE EXCEPTION 'document_version must not be empty'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.user_consents (user_id, document_type, document_version, ip_address, user_agent, created_by)
  VALUES ((SELECT auth.uid()), p_document_type, p_document_version, p_ip_address, p_user_agent, (SELECT auth.uid()));
END;
$$;


ALTER FUNCTION "public"."record_consent"("p_document_type" "text", "p_document_version" "text", "p_ip_address" "inet", "p_user_agent" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."record_consent"("p_document_type" "text", "p_document_version" "text", "p_ip_address" "inet", "p_user_agent" "text") IS 'Records user consent for a legal document. Append-only. Consumer: app/(auth)/actions.ts';



CREATE OR REPLACE FUNCTION "public"."record_email_event"("p_svix_id" "text", "p_email_id" "text", "p_event_type" "text", "p_occurred_at" timestamp with time zone, "p_payload" "jsonb" DEFAULT '{}'::"jsonb") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  INSERT INTO public.email_events (svix_id, email_id, event_type, occurred_at, payload)
  VALUES (p_svix_id, p_email_id, p_event_type, p_occurred_at, p_payload)
  ON CONFLICT (svix_id) DO NOTHING;

  RETURN FOUND;  -- true = newly recorded; false = duplicate (already processed)
END;
$$;


ALTER FUNCTION "public"."record_email_event"("p_svix_id" "text", "p_email_id" "text", "p_event_type" "text", "p_occurred_at" timestamp with time zone, "p_payload" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."record_email_event"("p_svix_id" "text", "p_email_id" "text", "p_event_type" "text", "p_occurred_at" timestamp with time zone, "p_payload" "jsonb") IS 'Idempotent webhook event recorder for email delivery events. Dedup via svix_id UNIQUE + ON CONFLICT DO NOTHING. Returns true if the event was newly recorded, false if it was a duplicate (already processed). SECURITY DEFINER bypasses RLS; role gate via public.assert_internal_role(p_allow_direct => true). Does NOT mutate email_logs (append-only): delivery status is derived on read via public.get_email_delivery_status.';



CREATE OR REPLACE FUNCTION "public"."register_push_token"("p_token" "text", "p_platform" "text", "p_device_id" "text" DEFAULT NULL::"text") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_user_id uuid;
  v_id      uuid;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF p_platform NOT IN ('ios', 'android') THEN
    RAISE EXCEPTION 'Invalid platform: must be ios or android' USING ERRCODE = '22023';
  END IF;

  IF p_token IS NULL OR trim(p_token) = '' THEN
    RAISE EXCEPTION 'Token must not be empty' USING ERRCODE = '22023';
  END IF;

  IF length(p_token) > 512 THEN
    RAISE EXCEPTION 'Token exceeds maximum length (512)' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.push_tokens (user_id, token, platform, device_id, last_seen_at, updated_at)
  VALUES (v_user_id, p_token, p_platform, p_device_id, now(), now())
  ON CONFLICT (user_id, token) DO UPDATE
    SET platform     = EXCLUDED.platform,
        device_id    = EXCLUDED.device_id,
        last_seen_at = now(),
        updated_at   = now()
  RETURNING id INTO v_id;

  -- Prune: keep only the 10 most recent tokens per user
  DELETE FROM public.push_tokens
   WHERE user_id = v_user_id
     AND id NOT IN (
       SELECT pt.id FROM public.push_tokens pt
        WHERE pt.user_id = v_user_id
        ORDER BY pt.last_seen_at DESC
        LIMIT 10
     );

  RETURN json_build_object('data', json_build_object('id', v_id), 'error', null);
END;
$$;


ALTER FUNCTION "public"."register_push_token"("p_token" "text", "p_platform" "text", "p_device_id" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."register_push_token"("p_token" "text", "p_platform" "text", "p_device_id" "text") IS 'Upsert a device push token for the calling user. Consumer: packages/hooks/src/use-notifications.ts';



CREATE OR REPLACE FUNCTION "public"."set_audit_user"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by = COALESCE(NEW.created_by, (SELECT auth.uid()));
    NEW.updated_by = COALESCE(NEW.updated_by, (SELECT auth.uid()));
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.updated_by = COALESCE((SELECT auth.uid()), NEW.updated_by);
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_audit_user"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."set_audit_user"() IS 'Auto-populate created_by/updated_by from auth.uid(), with COALESCE for explicit overrides';



CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."set_updated_at"() IS 'Set updated_at to now() on every row update';



CREATE OR REPLACE FUNCTION "public"."soft_delete_user_file"("p_file_id" "uuid") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_uid     uuid;
  v_bucket  text;
  v_path    text;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  IF p_file_id IS NULL THEN
    RAISE EXCEPTION 'file_id is required'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.user_files
     SET deleted_at = now(),
         deleted_by = v_uid,
         updated_by = v_uid
   WHERE id = p_file_id
     AND user_id = v_uid
     AND deleted_at IS NULL
  RETURNING bucket, storage_path
    INTO v_bucket, v_path;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'File not found, not owned by caller, or already deleted'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN json_build_object(
    'deleted',      true,
    'bucket',       v_bucket,
    'storage_path', v_path
  );
END;
$$;


ALTER FUNCTION "public"."soft_delete_user_file"("p_file_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."soft_delete_user_file"("p_file_id" "uuid") IS 'Soft-deletes a user_files row owned by the caller. Returns the bucket and storage_path so the caller can remove the underlying Storage object. Consumer: apps/web/lib/storage/file-actions.ts.';



CREATE OR REPLACE FUNCTION "public"."touch_user_activity"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  -- Use now() directly (not EXCLUDED.last_active_at) in the UPDATE branch so
  -- the source-of-truth timestamp is the server clock at update time, never
  -- a value derived from the VALUES tuple. Defensive against future callers
  -- that might pass an explicit timestamp.
  INSERT INTO public.user_activity (user_id, last_active_at)
  VALUES (v_uid, now())
  ON CONFLICT (user_id) DO UPDATE
    SET last_active_at = now()
    WHERE public.user_activity.last_active_at < now() - interval '1 minute';
END;
$$;


ALTER FUNCTION "public"."touch_user_activity"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."touch_user_activity"() IS 'Updates last_active_at for the calling user, throttled to once per minute via ON CONFLICT WHERE clause. Called from proxy.ts middleware (per request) and useActivityHeartbeat hook (every 60s while tab visible) fire-and-forget. SECURITY DEFINER bypasses user_activity RLS.';



CREATE OR REPLACE FUNCTION "public"."update_member_role"("p_user_id" "uuid", "p_new_role" "text", "p_org_id" "uuid") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_caller_id           uuid := (SELECT auth.uid());
  v_caller_org_role     text;
  v_target_current_role text;
  v_result              json;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF p_new_role NOT IN ('owner', 'admin', 'member') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: owner, admin, member', p_new_role
      USING ERRCODE = '22023';
  END IF;

  SELECT org_role INTO v_caller_org_role
  FROM public.profiles
  WHERE id = v_caller_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL;

  IF v_caller_org_role IS NULL OR v_caller_org_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  IF p_user_id = v_caller_id THEN
    RAISE EXCEPTION 'Cannot change your own role' USING ERRCODE = '42501';
  END IF;

  IF p_new_role = 'owner' AND v_caller_org_role <> 'owner' THEN
    RAISE EXCEPTION 'Only owners can promote to owner' USING ERRCODE = '42501';
  END IF;

  SELECT org_role INTO v_target_current_role
  FROM public.profiles
  WHERE id = p_user_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF v_target_current_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF v_target_current_role = 'owner' AND p_new_role != 'owner' THEN
    IF (
      SELECT count(*)
      FROM public.profiles
      WHERE organization_id = p_org_id
        AND org_role = 'owner'
        AND deleted_at IS NULL
        AND deactivated_at IS NULL
    ) <= 1 THEN
      RAISE EXCEPTION 'Cannot demote the last owner in an organization'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- No-op early return.
  IF v_target_current_role = p_new_role THEN
    RETURN json_build_object(
      'id',              p_user_id,
      'org_role',        p_new_role,
      'organization_id', p_org_id
    );
  END IF;

  PERFORM set_config('app.bypass_columns', 'org_role', true);

  UPDATE public.profiles
  SET org_role   = p_new_role,
      updated_at = now(),
      updated_by = v_caller_id
  WHERE id = p_user_id
    AND organization_id = p_org_id
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',              id,
    'org_role',        org_role,
    'organization_id', organization_id
  ) INTO v_result;

  PERFORM set_config('app.bypass_columns', '', true);

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Failed to update role' USING ERRCODE = 'P0002';
  END IF;

  -- Direct INSERT, see update_user_app_role for rationale.
  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    p_user_id,
    'profile.org_role.update',
    'profiles',
    p_user_id::text,
    jsonb_build_object('org_role', v_target_current_role, 'changed_by', v_caller_id, 'org_id', p_org_id),
    jsonb_build_object('org_role', p_new_role)
  );

  RETURN v_result;
END;
$$;


ALTER FUNCTION "public"."update_member_role"("p_user_id" "uuid", "p_new_role" "text", "p_org_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."update_member_role"("p_user_id" "uuid", "p_new_role" "text", "p_org_id" "uuid") IS 'Updates a user org_role within an organization and writes an audit_logs row directly. NOT via log_audit_event (same reason as update_user_app_role). No-op path does not emit audit row (intentional).';



CREATE OR REPLACE FUNCTION "public"."update_my_organization_name"("p_name" "text") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_uid       uuid;
  v_is_active boolean;
  v_result    json;
BEGIN
  -- Explicit auth check (SECURITY DEFINER bypasses RLS)
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  -- Check active status
  SELECT is_active INTO v_is_active
  FROM public.profiles
  WHERE id = v_uid AND deleted_at IS NULL;

  IF NOT COALESCE(v_is_active, false) THEN
    RAISE EXCEPTION 'Account is deactivated'
      USING ERRCODE = '28000';
  END IF;

  -- Validate name
  p_name := NULLIF(TRIM(p_name), '');
  IF p_name IS NULL OR length(p_name) < 2 OR length(p_name) > 100 THEN
    RAISE EXCEPTION 'Organization name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.organizations
  SET name = p_name,
      is_name_custom = true,
      updated_at = now(),
      updated_by = v_uid
  WHERE id = (SELECT organization_id FROM public.profiles WHERE id = v_uid AND deleted_at IS NULL)
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',             id,
    'name',           name,
    'slug',           slug,
    'is_name_custom', is_name_custom
  ) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Organization not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;


ALTER FUNCTION "public"."update_my_organization_name"("p_name" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."update_my_organization_name"("p_name" "text") IS 'Manually set organization name and lock auto-naming. Consumer: org settings form.';



CREATE OR REPLACE FUNCTION "public"."update_my_profile"("p_first_name" "text" DEFAULT NULL::"text", "p_last_name" "text" DEFAULT NULL::"text", "p_avatar_url" "text" DEFAULT NULL::"text", "p_timezone" "text" DEFAULT NULL::"text", "p_theme_preference" "text" DEFAULT NULL::"text", "p_clear_first_name" boolean DEFAULT false, "p_clear_last_name" boolean DEFAULT false, "p_clear_avatar_url" boolean DEFAULT false, "p_clear_timezone" boolean DEFAULT false) RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_uid    uuid;
  v_result json;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  p_first_name       := NULLIF(TRIM(p_first_name),       '');
  p_last_name        := NULLIF(TRIM(p_last_name),        '');
  p_timezone         := NULLIF(TRIM(p_timezone),         '');
  p_theme_preference := NULLIF(TRIM(p_theme_preference), '');

  IF p_first_name IS NOT NULL AND (length(p_first_name) < 2 OR length(p_first_name) > 100) THEN
    RAISE EXCEPTION 'first_name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  IF p_last_name IS NOT NULL AND (length(p_last_name) < 2 OR length(p_last_name) > 100) THEN
    RAISE EXCEPTION 'last_name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  IF p_avatar_url IS NOT NULL THEN
    IF length(p_avatar_url) > 2048 THEN
      RAISE EXCEPTION 'avatar_url must be 2048 characters or fewer'
        USING ERRCODE = '22023';
    END IF;
    -- Storage path format: {uuid}/avatar.webp (no protocol, must contain /)
    IF p_avatar_url LIKE '%://%' OR position('/' in p_avatar_url) = 0 THEN
      RAISE EXCEPTION 'avatar_url must be a storage path (e.g., uuid/avatar.webp), not a full URL'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  IF p_theme_preference IS NOT NULL AND p_theme_preference NOT IN ('light', 'dark', 'system') THEN
    RAISE EXCEPTION 'theme_preference must be one of: light, dark, system'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.profiles
  SET
    first_name = CASE
      WHEN p_clear_first_name THEN NULL
      WHEN p_first_name IS NOT NULL THEN p_first_name
      ELSE first_name
    END,
    last_name = CASE
      WHEN p_clear_last_name THEN NULL
      WHEN p_last_name IS NOT NULL THEN p_last_name
      ELSE last_name
    END,
    avatar_url = CASE
      WHEN p_clear_avatar_url THEN NULL
      WHEN p_avatar_url IS NOT NULL THEN p_avatar_url
      ELSE avatar_url
    END,
    timezone = CASE
      WHEN p_clear_timezone THEN NULL
      WHEN p_timezone IS NOT NULL THEN p_timezone
      ELSE timezone
    END,
    theme_preference = CASE
      WHEN p_theme_preference IS NOT NULL THEN p_theme_preference
      ELSE theme_preference
    END,
    updated_at = now(),
    updated_by = v_uid
  WHERE id = v_uid
    AND deleted_at IS NULL
  RETURNING json_build_object(
    'id',                      id,
    'organization_id',         organization_id,
    'email',                   email,
    'first_name',              first_name,
    'last_name',               last_name,
    'avatar_url',              avatar_url,
    'timezone',                timezone,
    'theme_preference',        theme_preference,
    'app_role',                app_role,
    'is_active',               is_active,
    'deactivated_at',          deactivated_at,
    'created_at',              created_at,
    'updated_at',              updated_at,
    'org_role',                org_role
  ) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF p_first_name IS NOT NULL AND NOT p_clear_first_name THEN
    UPDATE public.organizations
    SET name = LEFT(p_first_name, 85) || '''s organization',
        updated_at = now(),
        updated_by = v_uid
    WHERE id = (SELECT organization_id FROM public.profiles WHERE id = v_uid AND deleted_at IS NULL)
      AND is_name_custom = false
      AND deleted_at IS NULL;
  END IF;

  RETURN v_result;
END;
$$;


ALTER FUNCTION "public"."update_my_profile"("p_first_name" "text", "p_last_name" "text", "p_avatar_url" "text", "p_timezone" "text", "p_theme_preference" "text", "p_clear_first_name" boolean, "p_clear_last_name" boolean, "p_clear_avatar_url" boolean, "p_clear_timezone" boolean) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."update_my_profile"("p_first_name" "text", "p_last_name" "text", "p_avatar_url" "text", "p_timezone" "text", "p_theme_preference" "text", "p_clear_first_name" boolean, "p_clear_last_name" boolean, "p_clear_avatar_url" boolean, "p_clear_timezone" boolean) IS 'Updates current user profile fields including theme_preference. Auto-updates org name on first_name change if not manually customized. SECURITY DEFINER to write organizations table.';


SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."app_settings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "key" "text" NOT NULL,
    "value" "jsonb" NOT NULL,
    "description" "text",
    "value_type" "text" DEFAULT 'string'::"text" NOT NULL,
    "is_public" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "deleted_at" timestamp with time zone,
    "deleted_by" "uuid",
    CONSTRAINT "app_settings_value_type_check" CHECK (("value_type" = ANY (ARRAY['string'::"text", 'integer'::"text", 'boolean'::"text", 'json'::"text"])))
);

ALTER TABLE ONLY "public"."app_settings" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."app_settings" OWNER TO "postgres";


COMMENT ON TABLE "public"."app_settings" IS 'Global key-value configuration store';



CREATE OR REPLACE FUNCTION "public"."update_notification_flag"("p_key" "text", "p_value" boolean) RETURNS "public"."app_settings"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_result public.app_settings;
  v_allowed_keys text[] := ARRAY[
    'email_welcome_enabled'
  ];
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  IF NOT (p_key = ANY (v_allowed_keys)) THEN
    RAISE EXCEPTION 'Unknown notification flag: %', p_key
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.app_settings
     SET value      = to_jsonb(p_value),
         updated_at = now(),
         updated_by = (SELECT auth.uid())
   WHERE key = p_key
     AND deleted_at IS NULL
   RETURNING * INTO v_result;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Notification flag % not found. Run baseline seed.', p_key
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;


ALTER FUNCTION "public"."update_notification_flag"("p_key" "text", "p_value" boolean) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."update_notification_flag"("p_key" "text", "p_value" boolean) IS 'Update a notification flag (boolean). Admin only. Key whitelist enforced server-side.';



CREATE OR REPLACE FUNCTION "public"."update_user_app_role"("p_user_id" "uuid", "p_new_role" "text") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_temp', 'pg_catalog', 'public'
    AS $$
DECLARE
  v_caller_id           uuid := (SELECT auth.uid());
  v_target_current_role text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  IF p_new_role NOT IN ('admin', 'standard') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: admin, standard', p_new_role
      USING ERRCODE = '22023';
  END IF;

  IF p_user_id = v_caller_id THEN
    RAISE EXCEPTION 'Cannot change your own role' USING ERRCODE = '42501';
  END IF;

  IF p_new_role = 'standard' AND public.is_last_active_admin(p_user_id) THEN
    RAISE EXCEPTION 'Cannot demote the last active admin' USING ERRCODE = '42501';
  END IF;

  -- Lock + read for FOR UPDATE consistency (avoids before/after race with concurrent admin).
  SELECT app_role INTO v_target_current_role
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF v_target_current_role IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;

  -- Narrow bypass: app_role only.
  PERFORM set_config('app.bypass_columns', 'app_role', true);

  UPDATE public.profiles
  SET app_role   = p_new_role,
      updated_by = v_caller_id
  WHERE id = p_user_id AND deleted_at IS NULL;

  PERFORM set_config('app.bypass_columns', '', true);

  -- Direct INSERT (skips assert_internal_role gate which would reject authenticated callers).
  -- This RPC is SECURITY DEFINER owned by postgres, so INSERT privilege is held.
  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    p_user_id,
    'profile.app_role.update',
    'profiles',
    p_user_id::text,
    jsonb_build_object('app_role', v_target_current_role, 'changed_by', v_caller_id),
    jsonb_build_object('app_role', p_new_role)
  );

  RETURN json_build_object('id', p_user_id, 'app_role', p_new_role);
END;
$$;


ALTER FUNCTION "public"."update_user_app_role"("p_user_id" "uuid", "p_new_role" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."update_user_app_role"("p_user_id" "uuid", "p_new_role" "text") IS 'Updates a user app_role and writes an audit_logs row directly. NOT via log_audit_event, because that helper''s role gate rejects authenticated callers (the role mutation happens through PostgREST with session role=authenticated, which DEFINER does not change). Pass-2 review-loop regression fix 2026-05-23.';



CREATE OR REPLACE FUNCTION "public"."upsert_app_setting"("p_key" "text", "p_value" "jsonb", "p_description" "text" DEFAULT NULL::"text", "p_value_type" "text" DEFAULT 'string'::"text", "p_is_public" boolean DEFAULT false) RETURNS "public"."app_settings"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
DECLARE
  v_result public.app_settings;
  v_json_type text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  IF p_key !~ '^[a-z][a-z0-9_]{1,63}$' THEN
    RAISE EXCEPTION 'Invalid setting key: must be 2-64 lowercase alphanumeric chars starting with a letter'
      USING ERRCODE = '22023';
  END IF;

  -- Validate value matches declared type
  v_json_type := jsonb_typeof(p_value);
  CASE p_value_type
    WHEN 'string' THEN
      IF v_json_type != 'string' THEN
        RAISE EXCEPTION 'value must be a JSON string for value_type=string'
          USING ERRCODE = '22023';
      END IF;
    WHEN 'integer' THEN
      IF v_json_type != 'number' THEN
        RAISE EXCEPTION 'value must be a JSON number for value_type=integer'
          USING ERRCODE = '22023';
      END IF;
    WHEN 'boolean' THEN
      IF v_json_type != 'boolean' THEN
        RAISE EXCEPTION 'value must be a JSON boolean for value_type=boolean'
          USING ERRCODE = '22023';
      END IF;
    WHEN 'json' THEN
      NULL; -- any valid JSON is fine
    ELSE
      RAISE EXCEPTION 'Invalid value_type: must be string, integer, boolean, or json'
        USING ERRCODE = '22023';
  END CASE;

  INSERT INTO public.app_settings (key, value, description, value_type, is_public, created_by, updated_by)
  VALUES (p_key, p_value, p_description, p_value_type, p_is_public, (SELECT auth.uid()), (SELECT auth.uid()))
  ON CONFLICT (key)
  DO UPDATE SET
    value       = EXCLUDED.value,
    description = COALESCE(EXCLUDED.description, app_settings.description),
    value_type  = EXCLUDED.value_type,
    is_public   = EXCLUDED.is_public,
    updated_at  = now(),
    updated_by  = (SELECT auth.uid()),
    deleted_at  = NULL,
    deleted_by  = NULL
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$_$;


ALTER FUNCTION "public"."upsert_app_setting"("p_key" "text", "p_value" "jsonb", "p_description" "text", "p_value_type" "text", "p_is_public" boolean) OWNER TO "postgres";


COMMENT ON FUNCTION "public"."upsert_app_setting"("p_key" "text", "p_value" "jsonb", "p_description" "text", "p_value_type" "text", "p_is_public" boolean) IS 'Inserts or updates a global app setting. App admin only.';



CREATE OR REPLACE FUNCTION "public"."upsert_legal_page"("p_slug" "text", "p_title" "text", "p_content_html" "text", "p_is_published" boolean, "p_expected_updated_at" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_actor_id" "uuid" DEFAULT NULL::"uuid") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_uid           uuid;
  v_app_role      text;
  v_result        json;
BEGIN
  -- Defense-in-depth: only service_role may pass an explicit p_actor_id.
  -- Any other role attempting to spoof an actor must use their JWT identity.
  IF p_actor_id IS NOT NULL AND (SELECT auth.role()) <> 'service_role' THEN
    RAISE EXCEPTION 'p_actor_id can only be set by service_role callers'
      USING ERRCODE = '42501';
  END IF;

  -- Service-role callers (server actions, Edge Functions) pass the
  -- verified admin id directly. Other callers fall back to the JWT.
  v_uid := COALESCE(p_actor_id, (SELECT auth.uid()));
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  SELECT app_role INTO v_app_role
    FROM public.profiles
   WHERE id = v_uid AND deleted_at IS NULL AND is_active = true;

  IF v_app_role IS NULL THEN
    RAISE EXCEPTION 'Account not found or deactivated' USING ERRCODE = '28000';
  END IF;

  IF v_app_role <> 'admin' THEN
    RAISE EXCEPTION 'Only admins can manage legal pages' USING ERRCODE = '42501';
  END IF;

  IF p_expected_updated_at IS NOT NULL THEN
    DECLARE
      v_current_updated_at timestamptz;
    BEGIN
      SELECT updated_at INTO v_current_updated_at
        FROM public.legal_pages
       WHERE slug = p_slug
       FOR UPDATE;

      IF v_current_updated_at IS NOT NULL
         AND v_current_updated_at <> p_expected_updated_at THEN
        RAISE EXCEPTION 'concurrent_modification'
          USING ERRCODE = '40001',
                DETAIL = json_build_object(
                  'current_updated_at', v_current_updated_at
                )::text;
      END IF;
    END;
  END IF;

  INSERT INTO public.legal_pages (slug, title, content_html, is_published, published_at, created_by, updated_by)
  VALUES (p_slug, p_title, p_content_html, p_is_published,
          CASE WHEN p_is_published THEN now() ELSE NULL END, v_uid, v_uid)
  ON CONFLICT (slug) DO UPDATE SET
    title        = EXCLUDED.title,
    content_html = EXCLUDED.content_html,
    is_published = EXCLUDED.is_published,
    published_at = CASE
                     WHEN EXCLUDED.is_published AND NOT legal_pages.is_published THEN now()
                     WHEN NOT EXCLUDED.is_published THEN NULL
                     ELSE legal_pages.published_at
                   END,
    updated_by   = v_uid,
    deleted_at   = NULL,
    deleted_by   = NULL
  RETURNING json_build_object(
    'id', id, 'slug', slug, 'title', title, 'content_html', content_html,
    'is_published', is_published, 'published_at', published_at,
    'updated_at', updated_at, 'updated_by', updated_by,
    'updated_by_name', CASE
      WHEN updated_by IS NULL THEN NULL::text
      ELSE COALESCE(
        (SELECT COALESCE(NULLIF(trim(concat_ws(' ', pr.first_name, pr.last_name)), ''), pr.email)
         FROM public.profiles pr WHERE pr.id = updated_by AND pr.deleted_at IS NULL LIMIT 1),
        'Unknown user')
    END
  ) INTO v_result;

  RETURN v_result;
END;
$$;


ALTER FUNCTION "public"."upsert_legal_page"("p_slug" "text", "p_title" "text", "p_content_html" "text", "p_is_published" boolean, "p_expected_updated_at" timestamp with time zone, "p_actor_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."upsert_legal_page"("p_slug" "text", "p_title" "text", "p_content_html" "text", "p_is_published" boolean, "p_expected_updated_at" timestamp with time zone, "p_actor_id" "uuid") IS 'Create or update a legal page (terms / privacy). Admin-only. service_role only: authenticated callers must go through the upsertLegalPageAction server action, which sanitizes HTML before invoking this RPC with the verified admin id. Hardened 2026-05-10: rejects p_actor_id from non-service_role callers.';



CREATE TABLE IF NOT EXISTS "public"."analytics_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "event_name" "text" NOT NULL,
    "properties" "jsonb",
    "session_id" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

ALTER TABLE ONLY "public"."analytics_events" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."analytics_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."analytics_events" IS 'Server-side product analytics events. Supplement to PostHog for DB-queryable analytics.';



CREATE TABLE IF NOT EXISTS "public"."audit_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "action" "text" NOT NULL,
    "entity_type" "text",
    "entity_id" "text",
    "before_data" "jsonb",
    "after_data" "jsonb",
    "ip_address" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

ALTER TABLE ONLY "public"."audit_logs" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."audit_logs" OWNER TO "postgres";


COMMENT ON TABLE "public"."audit_logs" IS 'Immutable audit trail. Records user actions on entities with before/after snapshots.';



CREATE TABLE IF NOT EXISTS "public"."email_events" (
    "id" bigint NOT NULL,
    "svix_id" "text" NOT NULL,
    "email_id" "text" NOT NULL,
    "event_type" "text" NOT NULL,
    "occurred_at" timestamp with time zone NOT NULL,
    "payload" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "email_events_event_type_check" CHECK (("event_type" = ANY (ARRAY['sent'::"text", 'delivered'::"text", 'delivery_delayed'::"text", 'opened'::"text", 'clicked'::"text", 'bounced'::"text", 'complained'::"text"])))
);

ALTER TABLE ONLY "public"."email_events" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."email_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."email_events" IS 'Append-only delivery-event log for emails (Resend webhooks). Deduped by svix_id (UNIQUE). Delivery status is DERIVED on read via public.get_email_delivery_status() by event-type precedence, never stored mutably on email_logs (which is append-only). Writes only via public.record_email_event (SECURITY DEFINER, service_role); the enforce_append_only trigger blocks UPDATE/DELETE.';



ALTER TABLE "public"."email_events" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."email_events_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."email_logs" (
    "id" bigint NOT NULL,
    "to_email" "text" NOT NULL,
    "subject" "text" NOT NULL,
    "template" "text" NOT NULL,
    "provider_id" "text",
    "status" "text" DEFAULT 'sent'::"text" NOT NULL,
    "error_message" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "delivered_at" timestamp with time zone,
    "opened_at" timestamp with time zone,
    "user_id" "uuid",
    CONSTRAINT "email_logs_status_check" CHECK (("status" = ANY (ARRAY['sent'::"text", 'delivered'::"text", 'opened'::"text", 'bounced'::"text", 'failed'::"text", 'complained'::"text", 'delivery_delayed'::"text"])))
);

ALTER TABLE ONLY "public"."email_logs" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."email_logs" OWNER TO "postgres";


COMMENT ON TABLE "public"."email_logs" IS 'Append-only log of all emails sent through the application.';



ALTER TABLE "public"."email_logs" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."email_logs_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."integration_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "service" "text" NOT NULL,
    "direction" "text" NOT NULL,
    "status_code" integer,
    "request_summary" "text",
    "response_summary" "text",
    "duration_ms" integer,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "integration_logs_direction_check" CHECK (("direction" = ANY (ARRAY['inbound'::"text", 'outbound'::"text"])))
);

ALTER TABLE ONLY "public"."integration_logs" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."integration_logs" OWNER TO "postgres";


COMMENT ON TABLE "public"."integration_logs" IS 'Tracks inbound/outbound third-party API calls (Stripe webhooks, email sends, etc.).';



CREATE TABLE IF NOT EXISTS "public"."legal_pages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "slug" "text" NOT NULL,
    "title" "text" NOT NULL,
    "content_html" "text" DEFAULT ''::"text" NOT NULL,
    "is_published" boolean DEFAULT false NOT NULL,
    "published_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "deleted_at" timestamp with time zone,
    "deleted_by" "uuid",
    CONSTRAINT "legal_pages_slug_check" CHECK (("slug" = ANY (ARRAY['terms'::"text", 'privacy'::"text"])))
);

ALTER TABLE ONLY "public"."legal_pages" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."legal_pages" OWNER TO "postgres";


COMMENT ON TABLE "public"."legal_pages" IS 'Legal content pages (terms of service, privacy policy). Managed by admins, publicly readable when published.';



CREATE TABLE IF NOT EXISTS "public"."notifications" (
    "id" bigint NOT NULL,
    "user_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "body" "text",
    "type" "text" DEFAULT 'info'::"text" NOT NULL,
    "is_read" boolean DEFAULT false NOT NULL,
    "read_at" timestamp with time zone,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "updated_by" "uuid",
    CONSTRAINT "notifications_type_check" CHECK (("type" = ANY (ARRAY['info'::"text", 'success'::"text", 'warning'::"text", 'error'::"text", 'system'::"text"])))
);

ALTER TABLE ONLY "public"."notifications" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."notifications" OWNER TO "postgres";


COMMENT ON TABLE "public"."notifications" IS 'In-app notifications per user. Types: info, success, warning, error, system.';



COMMENT ON COLUMN "public"."notifications"."type" IS 'Notification category: info, success, warning, error, system.';



COMMENT ON COLUMN "public"."notifications"."metadata" IS 'Arbitrary JSON payload for notification-specific data (link, entity_id, etc).';



ALTER TABLE "public"."notifications" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."notifications_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."organizations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "timezone" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "deleted_at" timestamp with time zone,
    "deleted_by" "uuid",
    "is_name_custom" boolean DEFAULT false NOT NULL
);

ALTER TABLE ONLY "public"."organizations" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."organizations" OWNER TO "postgres";


COMMENT ON TABLE "public"."organizations" IS 'RLS: SELECT guarded by get_my_organization_id() (a user sees only their own org, resolved from profiles.organization_id). UPDATE: org admin/owner only via is_org_admin() on their own org. INSERT: only via the auto_create_profile trigger (SECURITY DEFINER; bypasses RLS by design). DELETE: no policy by design; forks adding tenant-deletion must add an explicit DELETE policy or use a service-role RPC. Soft-delete via the deleted_at timestamp (RLS filters deleted_at IS NULL). Membership model: single-org-per-user (org_role on profiles, no organization_members junction table). Multi-org per user is a documented fork-time opt-in: see docs/specs/multi-org-readiness.md and ADR-0118.';



CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "first_name" "text",
    "last_name" "text",
    "app_role" "text" DEFAULT 'standard'::"text" NOT NULL,
    "organization_id" "uuid",
    "org_role" "text" DEFAULT 'member'::"text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "avatar_url" "text",
    "timezone" "text",
    "deactivated_at" timestamp with time zone,
    "deactivated_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "deleted_at" timestamp with time zone,
    "deleted_by" "uuid",
    "theme_preference" "text" DEFAULT 'light'::"text" NOT NULL,
    CONSTRAINT "profiles_avatar_url_max_length" CHECK ((("avatar_url" IS NULL) OR ("char_length"("avatar_url") <= 2048))),
    CONSTRAINT "profiles_first_name_max_length" CHECK ((("first_name" IS NULL) OR ("char_length"("first_name") <= 100))),
    CONSTRAINT "profiles_last_name_max_length" CHECK ((("last_name" IS NULL) OR ("char_length"("last_name") <= 100))),
    CONSTRAINT "profiles_new_app_role_check" CHECK (("app_role" = ANY (ARRAY['admin'::"text", 'standard'::"text"]))),
    CONSTRAINT "profiles_new_org_role_check" CHECK (("org_role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'member'::"text"]))),
    CONSTRAINT "profiles_theme_preference_check" CHECK (("theme_preference" = ANY (ARRAY['light'::"text", 'dark'::"text", 'system'::"text"]))),
    CONSTRAINT "profiles_timezone_max_length" CHECK ((("timezone" IS NULL) OR ("char_length"("timezone") <= 100)))
);

ALTER TABLE ONLY "public"."profiles" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" OWNER TO "postgres";


COMMENT ON TABLE "public"."profiles" IS 'RLS: SELECT own (auth.uid() = id), UPDATE own. INSERT: only via auto_create_profile trigger (SECURITY DEFINER; bypasses RLS by design). DELETE: no policy by design — use deactivate_user RPC for soft-delete. Forks needing hard-delete (GDPR erasure) must add explicit policy or service-role RPC.';



COMMENT ON COLUMN "public"."profiles"."theme_preference" IS 'User UI theme preference. One of: light, dark, system. Default light. Synced from next-themes on change. Read by ThemeSync on login to override localStorage.';



CREATE TABLE IF NOT EXISTS "public"."push_tokens" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "token" "text" NOT NULL,
    "platform" "text" NOT NULL,
    "device_id" "text",
    "last_seen_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "push_tokens_platform_check" CHECK (("platform" = ANY (ARRAY['ios'::"text", 'android'::"text"])))
);

ALTER TABLE ONLY "public"."push_tokens" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."push_tokens" OWNER TO "postgres";


COMMENT ON TABLE "public"."push_tokens" IS 'Device fingerprint table for push notification targeting. No audit columns (created_at/updated_at/created_by) by design: token rotation is high-frequency and audit value is minimal — the meaningful audit event is the notification send, recorded in integration_logs. Forks needing rotation audit must add audit columns + trigger explicitly.';



COMMENT ON COLUMN "public"."push_tokens"."token" IS 'Expo push token or native APNs/FCM token.';



COMMENT ON COLUMN "public"."push_tokens"."platform" IS 'ios or android — determines push provider routing.';



COMMENT ON COLUMN "public"."push_tokens"."device_id" IS 'Optional device identifier for multi-device management.';



COMMENT ON COLUMN "public"."push_tokens"."last_seen_at" IS 'Updated on every register_push_token call. Used to prune stale tokens.';



CREATE TABLE IF NOT EXISTS "public"."system_logs" (
    "id" bigint NOT NULL,
    "level" "text" NOT NULL,
    "source" "text" NOT NULL,
    "message" "text" NOT NULL,
    "context" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "system_logs_level_check" CHECK (("level" = ANY (ARRAY['error'::"text", 'warn'::"text", 'info'::"text", 'debug'::"text"])))
);

ALTER TABLE ONLY "public"."system_logs" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."system_logs" OWNER TO "postgres";


COMMENT ON TABLE "public"."system_logs" IS 'Structured server-side logs for debugging. Append-only, no audit fields. Recommended: purge rows older than 90 days via scheduled job.';



COMMENT ON COLUMN "public"."system_logs"."id" IS 'bigint (not uuid): append-only internal log, never exposed via API or referenced by FK. Sequential ID is more efficient for high-volume inserts and time-range scans.';



ALTER TABLE "public"."system_logs" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."system_logs_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."user_activity" (
    "user_id" "uuid" NOT NULL,
    "last_active_at" timestamp with time zone DEFAULT "now"() NOT NULL
)
WITH ("fillfactor"='80');

ALTER TABLE ONLY "public"."user_activity" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_activity" OWNER TO "postgres";


COMMENT ON TABLE "public"."user_activity" IS 'Throttled last-active timestamp per user. Updated at most once per minute via touch_user_activity() RPC (proxy middleware + client heartbeat). HOT-update friendly (fillfactor 80, no secondary indexes). Intentionally omits standard audit fields: last_active_at doubles as created_at, and an indexed updated_at would defeat the HOT design. Do NOT add a secondary index on last_active_at: it breaks HOT updates and triples write cost.';



CREATE TABLE IF NOT EXISTS "public"."user_consents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "document_type" "text" NOT NULL,
    "document_version" "text" NOT NULL,
    "accepted" boolean DEFAULT true NOT NULL,
    "ip_address" "inet",
    "user_agent" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    CONSTRAINT "document_version_max_length" CHECK (("length"("document_version") <= 50)),
    CONSTRAINT "user_consents_document_type_check" CHECK (("document_type" = ANY (ARRAY['terms_of_service'::"text", 'privacy_policy'::"text"])))
);

ALTER TABLE ONLY "public"."user_consents" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_consents" OWNER TO "postgres";


COMMENT ON TABLE "public"."user_consents" IS 'Append-only consent log for legal document acceptance. No UPDATE or DELETE policies (GDPR Article 7 compliance).';



CREATE TABLE IF NOT EXISTS "public"."user_files" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "bucket" "text" DEFAULT 'files'::"text" NOT NULL,
    "storage_path" "text" NOT NULL,
    "file_name" "text" NOT NULL,
    "file_size" bigint NOT NULL,
    "mime_type" "text" NOT NULL,
    "entity_type" "text",
    "entity_id" "uuid",
    "is_confirmed" boolean DEFAULT false NOT NULL,
    "confirmed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "deleted_at" timestamp with time zone,
    "deleted_by" "uuid",
    CONSTRAINT "chk_user_files_bucket" CHECK (("bucket" = ANY (ARRAY['files'::"text", 'temp'::"text", 'avatars'::"text", 'app-assets'::"text"])))
);

ALTER TABLE ONLY "public"."user_files" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_files" OWNER TO "postgres";


COMMENT ON TABLE "public"."user_files" IS 'Tracks uploaded files across storage buckets with metadata and confirmation status.';



ALTER TABLE ONLY "public"."analytics_events"
    ADD CONSTRAINT "analytics_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."app_settings"
    ADD CONSTRAINT "app_settings_key_key" UNIQUE ("key");



ALTER TABLE ONLY "public"."app_settings"
    ADD CONSTRAINT "app_settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."email_events"
    ADD CONSTRAINT "email_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."email_events"
    ADD CONSTRAINT "email_events_svix_id_key" UNIQUE ("svix_id");



ALTER TABLE ONLY "public"."email_logs"
    ADD CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."integration_logs"
    ADD CONSTRAINT "integration_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."legal_pages"
    ADD CONSTRAINT "legal_pages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."legal_pages"
    ADD CONSTRAINT "legal_pages_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_new_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."push_tokens"
    ADD CONSTRAINT "push_tokens_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."push_tokens"
    ADD CONSTRAINT "push_tokens_user_id_token_key" UNIQUE ("user_id", "token");



ALTER TABLE ONLY "public"."system_logs"
    ADD CONSTRAINT "system_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_activity"
    ADD CONSTRAINT "user_activity_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."user_consents"
    ADD CONSTRAINT "user_consents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_files"
    ADD CONSTRAINT "user_files_pkey" PRIMARY KEY ("id");



CREATE UNIQUE INDEX "email_logs_welcome_per_user" ON "public"."email_logs" USING "btree" ("user_id", "template") WHERE (("template" = 'welcome'::"text") AND ("user_id" IS NOT NULL));



CREATE INDEX "idx_analytics_events_event_name" ON "public"."analytics_events" USING "btree" ("event_name");



CREATE INDEX "idx_analytics_events_user_id_created_at" ON "public"."analytics_events" USING "btree" ("user_id", "created_at");



CREATE INDEX "idx_app_settings_key_pattern" ON "public"."app_settings" USING "btree" ("key" "text_pattern_ops") WHERE ("deleted_at" IS NULL);



CREATE INDEX "idx_audit_logs_action_trgm" ON "public"."audit_logs" USING "gin" ("public"."immutable_unaccent"("action") "extensions"."gin_trgm_ops");



CREATE INDEX "idx_audit_logs_created_at_id" ON "public"."audit_logs" USING "btree" ("created_at" DESC, "id" DESC);



CREATE INDEX "idx_audit_logs_entity" ON "public"."audit_logs" USING "btree" ("entity_type", "entity_id");



CREATE INDEX "idx_audit_logs_entity_id_trgm" ON "public"."audit_logs" USING "gin" ("public"."immutable_unaccent"("entity_id") "extensions"."gin_trgm_ops");



CREATE INDEX "idx_audit_logs_entity_type_trgm" ON "public"."audit_logs" USING "gin" ("public"."immutable_unaccent"("entity_type") "extensions"."gin_trgm_ops");



CREATE INDEX "idx_audit_logs_user_id_created_at" ON "public"."audit_logs" USING "btree" ("user_id", "created_at");



CREATE INDEX "idx_email_events_email_id" ON "public"."email_events" USING "btree" ("email_id");



CREATE INDEX "idx_email_logs_provider_id" ON "public"."email_logs" USING "btree" ("provider_id") WHERE ("provider_id" IS NOT NULL);



CREATE INDEX "idx_email_logs_template_status" ON "public"."email_logs" USING "btree" ("template", "status");



CREATE INDEX "idx_email_logs_user_template" ON "public"."email_logs" USING "btree" ("user_id", "template");



CREATE INDEX "idx_integration_logs_service_created_at" ON "public"."integration_logs" USING "btree" ("service", "created_at");



CREATE INDEX "idx_notifications_user_created" ON "public"."notifications" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "idx_notifications_user_unread" ON "public"."notifications" USING "btree" ("user_id", "is_read") WHERE ("is_read" = false);



CREATE UNIQUE INDEX "idx_profiles_email" ON "public"."profiles" USING "btree" ("email");



CREATE INDEX "idx_profiles_email_trgm" ON "public"."profiles" USING "gin" ("public"."immutable_unaccent"("email") "extensions"."gin_trgm_ops");



CREATE INDEX "idx_profiles_first_name_trgm" ON "public"."profiles" USING "gin" ("public"."immutable_unaccent"("first_name") "extensions"."gin_trgm_ops");



CREATE INDEX "idx_profiles_last_name_trgm" ON "public"."profiles" USING "gin" ("public"."immutable_unaccent"("last_name") "extensions"."gin_trgm_ops");



CREATE INDEX "idx_profiles_org_role" ON "public"."profiles" USING "btree" ("organization_id", "org_role");



CREATE INDEX "idx_profiles_organization_id" ON "public"."profiles" USING "btree" ("organization_id");



CREATE INDEX "idx_push_tokens_token" ON "public"."push_tokens" USING "btree" ("token");



CREATE INDEX "idx_push_tokens_user_id" ON "public"."push_tokens" USING "btree" ("user_id");



CREATE INDEX "idx_system_logs_created_at" ON "public"."system_logs" USING "btree" ("created_at");



CREATE INDEX "idx_system_logs_level" ON "public"."system_logs" USING "btree" ("level");



CREATE INDEX "idx_user_consents_lookup" ON "public"."user_consents" USING "btree" ("user_id", "document_type", "created_at" DESC);



CREATE INDEX "idx_user_consents_user_id" ON "public"."user_consents" USING "btree" ("user_id");



CREATE INDEX "idx_user_files_entity" ON "public"."user_files" USING "btree" ("entity_type", "entity_id") WHERE ("is_confirmed" = true);



CREATE INDEX "idx_user_files_unconfirmed" ON "public"."user_files" USING "btree" ("created_at") WHERE ("is_confirmed" = false);



CREATE INDEX "idx_user_files_user_active" ON "public"."user_files" USING "btree" ("user_id", "created_at" DESC) WHERE ("deleted_at" IS NULL);



CREATE OR REPLACE TRIGGER "append_only_analytics_events" BEFORE DELETE OR UPDATE ON "public"."analytics_events" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_append_only"();



CREATE OR REPLACE TRIGGER "append_only_audit_logs" BEFORE DELETE OR UPDATE ON "public"."audit_logs" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_append_only"();



CREATE OR REPLACE TRIGGER "append_only_email_events" BEFORE DELETE OR UPDATE ON "public"."email_events" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_append_only"();



CREATE OR REPLACE TRIGGER "append_only_email_logs" BEFORE DELETE OR UPDATE ON "public"."email_logs" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_append_only"();



CREATE OR REPLACE TRIGGER "append_only_integration_logs" BEFORE DELETE OR UPDATE ON "public"."integration_logs" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_append_only"();



CREATE OR REPLACE TRIGGER "append_only_system_logs" BEFORE DELETE OR UPDATE ON "public"."system_logs" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_append_only"();



CREATE OR REPLACE TRIGGER "append_only_user_consents" BEFORE DELETE OR UPDATE ON "public"."user_consents" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_append_only"();



CREATE OR REPLACE TRIGGER "broadcast_admin_users_change" AFTER INSERT OR DELETE OR UPDATE OF "app_role", "is_active", "deactivated_at", "first_name", "last_name", "avatar_url", "email" ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."broadcast_admin_users_change"();



COMMENT ON TRIGGER "broadcast_admin_users_change" ON "public"."profiles" IS 'Broadcasts Realtime event on admin-relevant profiles changes. Extended in 20260510221902 to cover name/avatar/email so the admin Edit User dialog refreshes other admin sessions live.';



CREATE OR REPLACE TRIGGER "broadcast_app_settings_update" AFTER UPDATE ON "public"."app_settings" FOR EACH ROW EXECUTE FUNCTION "public"."broadcast_app_settings_change"();



CREATE OR REPLACE TRIGGER "broadcast_audit_log_insert" AFTER INSERT ON "public"."audit_logs" FOR EACH ROW EXECUTE FUNCTION "public"."broadcast_audit_log_insert"();



CREATE OR REPLACE TRIGGER "broadcast_legal_pages_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."legal_pages" FOR EACH ROW EXECUTE FUNCTION "public"."broadcast_legal_pages_change"();



CREATE OR REPLACE TRIGGER "broadcast_profile_update" AFTER UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."broadcast_profile_change"();



CREATE OR REPLACE TRIGGER "protect_profile_fields" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."protect_profile_fields"();



CREATE OR REPLACE TRIGGER "set_audit_user" BEFORE INSERT OR UPDATE ON "public"."app_settings" FOR EACH ROW EXECUTE FUNCTION "public"."set_audit_user"();



CREATE OR REPLACE TRIGGER "set_audit_user" BEFORE INSERT OR UPDATE ON "public"."organizations" FOR EACH ROW EXECUTE FUNCTION "public"."set_audit_user"();



CREATE OR REPLACE TRIGGER "set_audit_user" BEFORE INSERT OR UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_audit_user"();



CREATE OR REPLACE TRIGGER "set_legal_pages_updated_at" BEFORE UPDATE ON "public"."legal_pages" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_notifications_updated_at" BEFORE UPDATE ON "public"."notifications" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."app_settings" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."organizations" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."push_tokens" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_updated_at" BEFORE UPDATE ON "public"."user_files" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



ALTER TABLE ONLY "public"."analytics_events"
    ADD CONSTRAINT "analytics_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."app_settings"
    ADD CONSTRAINT "app_settings_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."app_settings"
    ADD CONSTRAINT "app_settings_deleted_by_fkey" FOREIGN KEY ("deleted_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."app_settings"
    ADD CONSTRAINT "app_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."audit_logs"
    ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."email_logs"
    ADD CONSTRAINT "email_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."legal_pages"
    ADD CONSTRAINT "legal_pages_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."legal_pages"
    ADD CONSTRAINT "legal_pages_deleted_by_fkey" FOREIGN KEY ("deleted_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."legal_pages"
    ADD CONSTRAINT "legal_pages_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_deleted_by_fkey" FOREIGN KEY ("deleted_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_new_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_new_deactivated_by_fkey" FOREIGN KEY ("deactivated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_new_deleted_by_fkey" FOREIGN KEY ("deleted_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_new_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_new_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_new_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."push_tokens"
    ADD CONSTRAINT "push_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_activity"
    ADD CONSTRAINT "user_activity_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_consents"
    ADD CONSTRAINT "user_consents_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."user_consents"
    ADD CONSTRAINT "user_consents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."user_files"
    ADD CONSTRAINT "user_files_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."user_files"
    ADD CONSTRAINT "user_files_deleted_by_fkey" FOREIGN KEY ("deleted_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."user_files"
    ADD CONSTRAINT "user_files_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."user_files"
    ADD CONSTRAINT "user_files_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE "public"."analytics_events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "analytics_events_select_admin" ON "public"."analytics_events" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."app_settings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "app_settings_insert" ON "public"."app_settings" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "app_settings_select_admin" ON "public"."app_settings" FOR SELECT TO "authenticated" USING ((( SELECT "public"."is_admin"() AS "is_admin") AND ("deleted_at" IS NULL)));



CREATE POLICY "app_settings_select_public" ON "public"."app_settings" FOR SELECT TO "authenticated", "anon" USING ((("is_public" = true) AND ("deleted_at" IS NULL)));



CREATE POLICY "app_settings_update" ON "public"."app_settings" FOR UPDATE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."audit_logs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "audit_logs_select_admin" ON "public"."audit_logs" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."email_events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "email_events_select_admin" ON "public"."email_events" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."email_logs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "email_logs_select_admin" ON "public"."email_logs" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."integration_logs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "integration_logs_select_admin" ON "public"."integration_logs" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."legal_pages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "legal_pages_select_published" ON "public"."legal_pages" FOR SELECT TO "authenticated", "anon" USING ((("is_published" = true) AND ("deleted_at" IS NULL)));



ALTER TABLE "public"."notifications" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "notifications_select_own" ON "public"."notifications" FOR SELECT TO "authenticated" USING ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) OR ( SELECT "public"."is_admin"() AS "is_admin")));



CREATE POLICY "notifications_update_own" ON "public"."notifications" FOR UPDATE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."organizations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "organizations_select" ON "public"."organizations" FOR SELECT TO "authenticated" USING ((("id" = ( SELECT "public"."get_my_organization_id"() AS "get_my_organization_id")) AND ("deleted_at" IS NULL)));



CREATE POLICY "organizations_update" ON "public"."organizations" FOR UPDATE TO "authenticated" USING ((("id" = ( SELECT "public"."get_my_organization_id"() AS "get_my_organization_id")) AND ( SELECT "public"."is_org_admin"("organizations"."id") AS "is_org_admin") AND ("deleted_at" IS NULL))) WITH CHECK ((("id" = ( SELECT "public"."get_my_organization_id"() AS "get_my_organization_id")) AND ( SELECT "public"."is_org_admin"("organizations"."id") AS "is_org_admin") AND ("deleted_at" IS NULL)));



ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profiles_insert" ON "public"."profiles" FOR INSERT WITH CHECK (false);



COMMENT ON POLICY "profiles_insert" ON "public"."profiles" IS 'Explicit block: profiles are created only by auto_create_profile() (SECURITY DEFINER, bypasses RLS). Direct INSERT from application code is never allowed. Intent must be explicit here so future devs cannot accidentally add permissive INSERT access.';



CREATE POLICY "profiles_select" ON "public"."profiles" FOR SELECT TO "authenticated" USING (((("id" = ( SELECT "auth"."uid"() AS "uid")) AND ("deleted_at" IS NULL)) OR (("organization_id" IS NOT NULL) AND ("organization_id" = ( SELECT "public"."get_my_organization_id"() AS "get_my_organization_id")) AND ("deleted_at" IS NULL))));



CREATE POLICY "profiles_update" ON "public"."profiles" FOR UPDATE TO "authenticated" USING ((("id" = ( SELECT "auth"."uid"() AS "uid")) AND ("deleted_at" IS NULL))) WITH CHECK ((("id" = ( SELECT "auth"."uid"() AS "uid")) AND ("deleted_at" IS NULL)));



ALTER TABLE "public"."push_tokens" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "push_tokens_delete_own" ON "public"."push_tokens" FOR DELETE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "push_tokens_insert_own" ON "public"."push_tokens" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "push_tokens_select_own" ON "public"."push_tokens" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "push_tokens_update_own" ON "public"."push_tokens" FOR UPDATE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."system_logs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "system_logs_select_admin" ON "public"."system_logs" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."user_activity" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_activity_admin_read" ON "public"."user_activity" FOR SELECT TO "authenticated" USING ("public"."is_admin"());



ALTER TABLE "public"."user_consents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_files" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_files_delete" ON "public"."user_files" FOR DELETE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "user_files_insert" ON "public"."user_files" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "user_files_select" ON "public"."user_files" FOR SELECT TO "authenticated" USING ((("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("deleted_at" IS NULL)));



CREATE POLICY "user_files_update" ON "public"."user_files" FOR UPDATE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "users_insert_own_consents" ON "public"."user_consents" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "users_read_own_consents" ON "public"."user_consents" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));





ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";






ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."notifications";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."user_files";









GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";





























































































































































































































































































REVOKE ALL ON FUNCTION "public"."admin_update_user_profile"("p_user_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_avatar_url" "text", "p_clear_avatar" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_update_user_profile"("p_user_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_avatar_url" "text", "p_clear_avatar" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_update_user_profile"("p_user_id" "uuid", "p_first_name" "text", "p_last_name" "text", "p_avatar_url" "text", "p_clear_avatar" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."assert_internal_role"("p_allow_direct" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."assert_internal_role"("p_allow_direct" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."auto_create_profile"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."auto_create_profile"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."broadcast_admin_users_change"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."broadcast_admin_users_change"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."broadcast_app_settings_change"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."broadcast_app_settings_change"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."broadcast_audit_log_insert"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."broadcast_audit_log_insert"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."broadcast_legal_pages_change"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."broadcast_legal_pages_change"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."broadcast_profile_change"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."broadcast_profile_change"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."bulk_insert_notifications"("p_rows" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."bulk_insert_notifications"("p_rows" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."check_user_consent"("p_document_type" "text", "p_document_version" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."check_user_consent"("p_document_type" "text", "p_document_version" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_user_consent"("p_document_type" "text", "p_document_version" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cleanup_orphan_user_files"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cleanup_orphan_user_files"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."confirm_user_file"("p_file_id" "uuid", "p_entity_type" "text", "p_entity_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."confirm_user_file"("p_file_id" "uuid", "p_entity_type" "text", "p_entity_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."confirm_user_file"("p_file_id" "uuid", "p_entity_type" "text", "p_entity_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_notification"("p_user_id" "uuid", "p_title" "text", "p_body" "text", "p_type" "text", "p_metadata" "jsonb", "p_created_by" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_notification"("p_user_id" "uuid", "p_title" "text", "p_body" "text", "p_type" "text", "p_metadata" "jsonb", "p_created_by" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_user_file"("p_bucket" "text", "p_storage_path" "text", "p_file_name" "text", "p_file_size" bigint, "p_mime_type" "text", "p_entity_type" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_user_file"("p_bucket" "text", "p_storage_path" "text", "p_file_name" "text", "p_file_size" bigint, "p_mime_type" "text", "p_entity_type" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_user_file"("p_bucket" "text", "p_storage_path" "text", "p_file_name" "text", "p_file_size" bigint, "p_mime_type" "text", "p_entity_type" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."deactivate_user"("p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."deactivate_user"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."deactivate_user"("p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."delete_stale_push_tokens"("p_pairs" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."delete_stale_push_tokens"("p_pairs" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."enforce_append_only"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."enforce_append_only"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_admin_audit_logs"("p_cursor" "text", "p_page_size" integer, "p_search" "text", "p_user_id" "uuid", "p_action" "text", "p_entity_type" "text", "p_date_from" timestamp with time zone, "p_date_to" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_admin_audit_logs"("p_cursor" "text", "p_page_size" integer, "p_search" "text", "p_user_id" "uuid", "p_action" "text", "p_entity_type" "text", "p_date_from" timestamp with time zone, "p_date_to" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_admin_audit_logs"("p_cursor" "text", "p_page_size" integer, "p_search" "text", "p_user_id" "uuid", "p_action" "text", "p_entity_type" "text", "p_date_from" timestamp with time zone, "p_date_to" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_admin_users"("p_page" integer, "p_page_size" integer, "p_search" "text", "p_role" "text", "p_status" "text", "p_sort_by" "text", "p_sort_dir" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_admin_users"("p_page" integer, "p_page_size" integer, "p_search" "text", "p_role" "text", "p_status" "text", "p_sort_by" "text", "p_sort_dir" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_admin_users"("p_page" integer, "p_page_size" integer, "p_search" "text", "p_role" "text", "p_status" "text", "p_sort_by" "text", "p_sort_dir" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_alert_email"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_alert_email"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_all_legal_pages"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_all_legal_pages"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_all_legal_pages"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_all_legal_pages"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_app_settings"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_app_settings"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_app_settings"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_email_delivery_status"("p_email_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_email_delivery_status"("p_email_id" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_legal_page"("p_slug" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."get_legal_page"("p_slug" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_legal_page"("p_slug" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_my_notifications"("p_page" integer, "p_page_size" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_my_notifications"("p_page" integer, "p_page_size" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_notifications"("p_page" integer, "p_page_size" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_my_organization_id"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_my_organization_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_organization_id"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_my_profile"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_my_profile"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_profile"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_notification_flag"("p_key" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_notification_flag"("p_key" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_notification_flags"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_notification_flags"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_notification_flags"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_organization_members"("p_org_id" "uuid", "p_page" integer, "p_page_size" integer, "p_search" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_organization_members"("p_org_id" "uuid", "p_page" integer, "p_page_size" integer, "p_search" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_organization_members"("p_org_id" "uuid", "p_page" integer, "p_page_size" integer, "p_search" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_public_app_settings"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_public_app_settings"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_public_app_settings"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_push_tokens_for_users"("p_user_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_push_tokens_for_users"("p_user_ids" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_security_definer_grants"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_security_definer_grants"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_unread_notification_count"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_unread_notification_count"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_unread_notification_count"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."has_welcome_email"("p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."has_welcome_email"("p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."hypopg"(OUT "indexname" "text", OUT "indexrelid" "oid", OUT "indrelid" "oid", OUT "innatts" integer, OUT "indisunique" boolean, OUT "indkey" "int2vector", OUT "indcollation" "oidvector", OUT "indclass" "oidvector", OUT "indoption" "oidvector", OUT "indexprs" "pg_node_tree", OUT "indpred" "pg_node_tree", OUT "amid" "oid") TO "postgres";
GRANT ALL ON FUNCTION "public"."hypopg"(OUT "indexname" "text", OUT "indexrelid" "oid", OUT "indrelid" "oid", OUT "innatts" integer, OUT "indisunique" boolean, OUT "indkey" "int2vector", OUT "indcollation" "oidvector", OUT "indclass" "oidvector", OUT "indoption" "oidvector", OUT "indexprs" "pg_node_tree", OUT "indpred" "pg_node_tree", OUT "amid" "oid") TO "anon";
GRANT ALL ON FUNCTION "public"."hypopg"(OUT "indexname" "text", OUT "indexrelid" "oid", OUT "indrelid" "oid", OUT "innatts" integer, OUT "indisunique" boolean, OUT "indkey" "int2vector", OUT "indcollation" "oidvector", OUT "indclass" "oidvector", OUT "indoption" "oidvector", OUT "indexprs" "pg_node_tree", OUT "indpred" "pg_node_tree", OUT "amid" "oid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."hypopg"(OUT "indexname" "text", OUT "indexrelid" "oid", OUT "indrelid" "oid", OUT "innatts" integer, OUT "indisunique" boolean, OUT "indkey" "int2vector", OUT "indcollation" "oidvector", OUT "indclass" "oidvector", OUT "indoption" "oidvector", OUT "indexprs" "pg_node_tree", OUT "indpred" "pg_node_tree", OUT "amid" "oid") TO "service_role";



GRANT ALL ON FUNCTION "public"."hypopg_create_index"("sql_order" "text", OUT "indexrelid" "oid", OUT "indexname" "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."hypopg_create_index"("sql_order" "text", OUT "indexrelid" "oid", OUT "indexname" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."hypopg_create_index"("sql_order" "text", OUT "indexrelid" "oid", OUT "indexname" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."hypopg_create_index"("sql_order" "text", OUT "indexrelid" "oid", OUT "indexname" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."hypopg_drop_index"("indexid" "oid") TO "postgres";
GRANT ALL ON FUNCTION "public"."hypopg_drop_index"("indexid" "oid") TO "anon";
GRANT ALL ON FUNCTION "public"."hypopg_drop_index"("indexid" "oid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."hypopg_drop_index"("indexid" "oid") TO "service_role";



GRANT ALL ON FUNCTION "public"."hypopg_get_indexdef"("indexid" "oid") TO "postgres";
GRANT ALL ON FUNCTION "public"."hypopg_get_indexdef"("indexid" "oid") TO "anon";
GRANT ALL ON FUNCTION "public"."hypopg_get_indexdef"("indexid" "oid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."hypopg_get_indexdef"("indexid" "oid") TO "service_role";



GRANT ALL ON FUNCTION "public"."hypopg_hidden_indexes"() TO "postgres";
GRANT ALL ON FUNCTION "public"."hypopg_hidden_indexes"() TO "anon";
GRANT ALL ON FUNCTION "public"."hypopg_hidden_indexes"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."hypopg_hidden_indexes"() TO "service_role";



GRANT ALL ON FUNCTION "public"."hypopg_hide_index"("indexid" "oid") TO "postgres";
GRANT ALL ON FUNCTION "public"."hypopg_hide_index"("indexid" "oid") TO "anon";
GRANT ALL ON FUNCTION "public"."hypopg_hide_index"("indexid" "oid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."hypopg_hide_index"("indexid" "oid") TO "service_role";



GRANT ALL ON FUNCTION "public"."hypopg_relation_size"("indexid" "oid") TO "postgres";
GRANT ALL ON FUNCTION "public"."hypopg_relation_size"("indexid" "oid") TO "anon";
GRANT ALL ON FUNCTION "public"."hypopg_relation_size"("indexid" "oid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."hypopg_relation_size"("indexid" "oid") TO "service_role";



GRANT ALL ON FUNCTION "public"."hypopg_reset"() TO "postgres";
GRANT ALL ON FUNCTION "public"."hypopg_reset"() TO "anon";
GRANT ALL ON FUNCTION "public"."hypopg_reset"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."hypopg_reset"() TO "service_role";



GRANT ALL ON FUNCTION "public"."hypopg_reset_index"() TO "postgres";
GRANT ALL ON FUNCTION "public"."hypopg_reset_index"() TO "anon";
GRANT ALL ON FUNCTION "public"."hypopg_reset_index"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."hypopg_reset_index"() TO "service_role";



GRANT ALL ON FUNCTION "public"."hypopg_unhide_all_indexes"() TO "postgres";
GRANT ALL ON FUNCTION "public"."hypopg_unhide_all_indexes"() TO "anon";
GRANT ALL ON FUNCTION "public"."hypopg_unhide_all_indexes"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."hypopg_unhide_all_indexes"() TO "service_role";



GRANT ALL ON FUNCTION "public"."hypopg_unhide_index"("indexid" "oid") TO "postgres";
GRANT ALL ON FUNCTION "public"."hypopg_unhide_index"("indexid" "oid") TO "anon";
GRANT ALL ON FUNCTION "public"."hypopg_unhide_index"("indexid" "oid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."hypopg_unhide_index"("indexid" "oid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."immutable_unaccent"("text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."immutable_unaccent"("text") TO "anon";
GRANT ALL ON FUNCTION "public"."immutable_unaccent"("text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."immutable_unaccent"("text") TO "service_role";



GRANT ALL ON FUNCTION "public"."index_advisor"("query" "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."index_advisor"("query" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."index_advisor"("query" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."index_advisor"("query" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_last_active_admin"("p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_last_active_admin"("p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_org_admin"("p_org_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_org_admin"("p_org_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_org_admin"("p_org_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_valid_entity_type"("p_value" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_valid_entity_type"("p_value" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."log_analytics_event"("p_user_id" "uuid", "p_event_name" "text", "p_properties" "jsonb", "p_session_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."log_analytics_event"("p_user_id" "uuid", "p_event_name" "text", "p_properties" "jsonb", "p_session_id" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."log_audit_event"("p_user_id" "uuid", "p_action" "text", "p_entity_type" "text", "p_entity_id" "text", "p_before_data" "jsonb", "p_after_data" "jsonb", "p_ip_address" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."log_audit_event"("p_user_id" "uuid", "p_action" "text", "p_entity_type" "text", "p_entity_id" "text", "p_before_data" "jsonb", "p_after_data" "jsonb", "p_ip_address" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."log_email"("p_to_email" "text", "p_subject" "text", "p_template" "text", "p_provider_id" "text", "p_status" "text", "p_error_message" "text", "p_metadata" "jsonb", "p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."log_email"("p_to_email" "text", "p_subject" "text", "p_template" "text", "p_provider_id" "text", "p_status" "text", "p_error_message" "text", "p_metadata" "jsonb", "p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."log_event"("p_level" "text", "p_source" "text", "p_message" "text", "p_context" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."log_event"("p_level" "text", "p_source" "text", "p_message" "text", "p_context" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."log_integration_event"("p_service" "text", "p_direction" "text", "p_status_code" integer, "p_request_summary" "text", "p_response_summary" "text", "p_duration_ms" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."log_integration_event"("p_service" "text", "p_direction" "text", "p_status_code" integer, "p_request_summary" "text", "p_response_summary" "text", "p_duration_ms" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."mark_all_notifications_read"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."mark_all_notifications_read"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."mark_all_notifications_read"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."mark_notification_read"("p_notification_id" bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."mark_notification_read"("p_notification_id" bigint) TO "authenticated";
GRANT ALL ON FUNCTION "public"."mark_notification_read"("p_notification_id" bigint) TO "service_role";



REVOKE ALL ON FUNCTION "public"."protect_profile_fields"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."protect_profile_fields"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."purge_analytics_events"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."purge_analytics_events"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."purge_email_events"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."purge_email_events"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."purge_email_logs"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."purge_email_logs"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."purge_integration_logs"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."purge_integration_logs"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."purge_system_logs"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."purge_system_logs"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."reactivate_user"("p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reactivate_user"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."reactivate_user"("p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."record_consent"("p_document_type" "text", "p_document_version" "text", "p_ip_address" "inet", "p_user_agent" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."record_consent"("p_document_type" "text", "p_document_version" "text", "p_ip_address" "inet", "p_user_agent" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."record_consent"("p_document_type" "text", "p_document_version" "text", "p_ip_address" "inet", "p_user_agent" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."record_email_event"("p_svix_id" "text", "p_email_id" "text", "p_event_type" "text", "p_occurred_at" timestamp with time zone, "p_payload" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."record_email_event"("p_svix_id" "text", "p_email_id" "text", "p_event_type" "text", "p_occurred_at" timestamp with time zone, "p_payload" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."register_push_token"("p_token" "text", "p_platform" "text", "p_device_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."register_push_token"("p_token" "text", "p_platform" "text", "p_device_id" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."register_push_token"("p_token" "text", "p_platform" "text", "p_device_id" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_audit_user"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_audit_user"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_updated_at"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."soft_delete_user_file"("p_file_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."soft_delete_user_file"("p_file_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."soft_delete_user_file"("p_file_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."touch_user_activity"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."touch_user_activity"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."touch_user_activity"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_member_role"("p_user_id" "uuid", "p_new_role" "text", "p_org_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_member_role"("p_user_id" "uuid", "p_new_role" "text", "p_org_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_member_role"("p_user_id" "uuid", "p_new_role" "text", "p_org_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_my_organization_name"("p_name" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_my_organization_name"("p_name" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_my_organization_name"("p_name" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_my_profile"("p_first_name" "text", "p_last_name" "text", "p_avatar_url" "text", "p_timezone" "text", "p_theme_preference" "text", "p_clear_first_name" boolean, "p_clear_last_name" boolean, "p_clear_avatar_url" boolean, "p_clear_timezone" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_my_profile"("p_first_name" "text", "p_last_name" "text", "p_avatar_url" "text", "p_timezone" "text", "p_theme_preference" "text", "p_clear_first_name" boolean, "p_clear_last_name" boolean, "p_clear_avatar_url" boolean, "p_clear_timezone" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_my_profile"("p_first_name" "text", "p_last_name" "text", "p_avatar_url" "text", "p_timezone" "text", "p_theme_preference" "text", "p_clear_first_name" boolean, "p_clear_last_name" boolean, "p_clear_avatar_url" boolean, "p_clear_timezone" boolean) TO "service_role";



GRANT ALL ON TABLE "public"."app_settings" TO "anon";
GRANT ALL ON TABLE "public"."app_settings" TO "authenticated";
GRANT ALL ON TABLE "public"."app_settings" TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_notification_flag"("p_key" "text", "p_value" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_notification_flag"("p_key" "text", "p_value" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_notification_flag"("p_key" "text", "p_value" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_user_app_role"("p_user_id" "uuid", "p_new_role" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_user_app_role"("p_user_id" "uuid", "p_new_role" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_user_app_role"("p_user_id" "uuid", "p_new_role" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."upsert_app_setting"("p_key" "text", "p_value" "jsonb", "p_description" "text", "p_value_type" "text", "p_is_public" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."upsert_app_setting"("p_key" "text", "p_value" "jsonb", "p_description" "text", "p_value_type" "text", "p_is_public" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."upsert_app_setting"("p_key" "text", "p_value" "jsonb", "p_description" "text", "p_value_type" "text", "p_is_public" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."upsert_legal_page"("p_slug" "text", "p_title" "text", "p_content_html" "text", "p_is_published" boolean, "p_expected_updated_at" timestamp with time zone, "p_actor_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."upsert_legal_page"("p_slug" "text", "p_title" "text", "p_content_html" "text", "p_is_published" boolean, "p_expected_updated_at" timestamp with time zone, "p_actor_id" "uuid") TO "service_role";
























GRANT SELECT,MAINTAIN ON TABLE "public"."analytics_events" TO "anon";
GRANT SELECT,MAINTAIN ON TABLE "public"."analytics_events" TO "authenticated";
GRANT ALL ON TABLE "public"."analytics_events" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."audit_logs" TO "anon";
GRANT SELECT,MAINTAIN ON TABLE "public"."audit_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."audit_logs" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."email_events" TO "anon";
GRANT SELECT,MAINTAIN ON TABLE "public"."email_events" TO "authenticated";
GRANT ALL ON TABLE "public"."email_events" TO "service_role";



GRANT ALL ON SEQUENCE "public"."email_events_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."email_events_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."email_events_id_seq" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."email_logs" TO "anon";
GRANT SELECT,MAINTAIN ON TABLE "public"."email_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."email_logs" TO "service_role";



GRANT ALL ON SEQUENCE "public"."email_logs_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."email_logs_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."email_logs_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."hypopg_list_indexes" TO "postgres";
GRANT ALL ON TABLE "public"."hypopg_list_indexes" TO "anon";
GRANT ALL ON TABLE "public"."hypopg_list_indexes" TO "authenticated";
GRANT ALL ON TABLE "public"."hypopg_list_indexes" TO "service_role";



GRANT ALL ON TABLE "public"."hypopg_hidden_indexes" TO "postgres";
GRANT ALL ON TABLE "public"."hypopg_hidden_indexes" TO "anon";
GRANT ALL ON TABLE "public"."hypopg_hidden_indexes" TO "authenticated";
GRANT ALL ON TABLE "public"."hypopg_hidden_indexes" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."integration_logs" TO "anon";
GRANT SELECT,MAINTAIN ON TABLE "public"."integration_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."integration_logs" TO "service_role";



GRANT ALL ON TABLE "public"."legal_pages" TO "anon";
GRANT ALL ON TABLE "public"."legal_pages" TO "authenticated";
GRANT ALL ON TABLE "public"."legal_pages" TO "service_role";



GRANT ALL ON TABLE "public"."notifications" TO "anon";
GRANT ALL ON TABLE "public"."notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."notifications" TO "service_role";



GRANT ALL ON SEQUENCE "public"."notifications_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."notifications_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."notifications_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."organizations" TO "anon";
GRANT ALL ON TABLE "public"."organizations" TO "authenticated";
GRANT ALL ON TABLE "public"."organizations" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."push_tokens" TO "anon";
GRANT ALL ON TABLE "public"."push_tokens" TO "authenticated";
GRANT ALL ON TABLE "public"."push_tokens" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."system_logs" TO "anon";
GRANT SELECT,MAINTAIN ON TABLE "public"."system_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."system_logs" TO "service_role";



GRANT ALL ON SEQUENCE "public"."system_logs_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."system_logs_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."system_logs_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."user_activity" TO "anon";
GRANT ALL ON TABLE "public"."user_activity" TO "authenticated";
GRANT ALL ON TABLE "public"."user_activity" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."user_consents" TO "anon";
GRANT SELECT,MAINTAIN ON TABLE "public"."user_consents" TO "authenticated";
GRANT ALL ON TABLE "public"."user_consents" TO "service_role";



GRANT ALL ON TABLE "public"."user_files" TO "anon";
GRANT ALL ON TABLE "public"."user_files" TO "authenticated";
GRANT ALL ON TABLE "public"."user_files" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";

































--
-- Dumped schema changes for auth and storage
--

CREATE OR REPLACE TRIGGER "on_auth_user_created" AFTER INSERT ON "auth"."users" FOR EACH ROW EXECUTE FUNCTION "public"."auto_create_profile"();



CREATE POLICY "Admins can delete app assets" ON "storage"."objects" FOR DELETE TO "authenticated" USING ((("bucket_id" = 'app-assets'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = "auth"."uid"()) AND ("profiles"."app_role" = 'admin'::"text"))))));



CREATE POLICY "Admins can update app assets" ON "storage"."objects" FOR UPDATE TO "authenticated" USING ((("bucket_id" = 'app-assets'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = "auth"."uid"()) AND ("profiles"."app_role" = 'admin'::"text")))))) WITH CHECK ((("bucket_id" = 'app-assets'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = "auth"."uid"()) AND ("profiles"."app_role" = 'admin'::"text"))))));



CREATE POLICY "Admins can upload app assets" ON "storage"."objects" FOR INSERT TO "authenticated" WITH CHECK ((("bucket_id" = 'app-assets'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."profiles"
  WHERE (("profiles"."id" = "auth"."uid"()) AND ("profiles"."app_role" = 'admin'::"text"))))));



CREATE POLICY "Anyone can view app assets" ON "storage"."objects" FOR SELECT USING (("bucket_id" = 'app-assets'::"text"));



CREATE POLICY "Authenticated users can view avatars" ON "storage"."objects" FOR SELECT TO "authenticated" USING (("bucket_id" = 'avatars'::"text"));



CREATE POLICY "User can delete own avatar" ON "storage"."objects" FOR DELETE USING ((("bucket_id" = 'avatars'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text")));



CREATE POLICY "User can update own avatar" ON "storage"."objects" FOR UPDATE USING ((("bucket_id" = 'avatars'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text"))) WITH CHECK ((("bucket_id" = 'avatars'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text")));



CREATE POLICY "User can upload own avatar" ON "storage"."objects" FOR INSERT WITH CHECK ((("bucket_id" = 'avatars'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text")));



CREATE POLICY "files_delete" ON "storage"."objects" FOR DELETE TO "authenticated" USING ((("bucket_id" = 'files'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text")));



CREATE POLICY "files_insert" ON "storage"."objects" FOR INSERT TO "authenticated" WITH CHECK ((("bucket_id" = 'files'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text")));



CREATE POLICY "files_select" ON "storage"."objects" FOR SELECT TO "authenticated" USING ((("bucket_id" = 'files'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text")));



CREATE POLICY "files_update" ON "storage"."objects" FOR UPDATE TO "authenticated" USING ((("bucket_id" = 'files'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text"))) WITH CHECK ((("bucket_id" = 'files'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text")));



CREATE POLICY "temp_delete" ON "storage"."objects" FOR DELETE TO "authenticated" USING ((("bucket_id" = 'temp'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text")));



CREATE POLICY "temp_insert" ON "storage"."objects" FOR INSERT TO "authenticated" WITH CHECK ((("bucket_id" = 'temp'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text")));



CREATE POLICY "temp_select" ON "storage"."objects" FOR SELECT TO "authenticated" USING ((("bucket_id" = 'temp'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text")));



CREATE POLICY "temp_update" ON "storage"."objects" FOR UPDATE TO "authenticated" USING ((("bucket_id" = 'temp'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text"))) WITH CHECK ((("bucket_id" = 'temp'::"text") AND (("storage"."foldername"("name"))[1] = (( SELECT "auth"."uid"() AS "uid"))::"text")));


-- Restore search_path for seed.sql: the pg_dump header sets search_path='' (session-level)
-- which would make unqualified table references in seed.sql fail if the CLI reuses the session.
RESET search_path;
