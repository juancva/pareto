BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM auth.users WHERE deleted_at IS NULL)
     AND NOT EXISTS (
       SELECT 1 FROM identity_private.issuers WHERE key = 'supabase' AND issuer IS NOT NULL
     ) THEN
    RAISE EXCEPTION 'Register the exact Supabase token issuer before switching existing sessions'
      USING ERRCODE = '55000';
  END IF;
END;
$$;

CREATE FUNCTION identity_private.session_actor(p_include_inactive boolean) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH token AS (SELECT auth.jwt() AS claims),
  verified_context AS (
    SELECT i.key, token.claims->>'sub' AS subject,
           CASE WHEN pg_input_is_valid(token.claims->>'session_id', 'uuid')
                THEN (token.claims->>'session_id')::uuid END AS session_id
    FROM token
    JOIN identity_private.issuers i ON i.issuer = token.claims->>'iss' AND i.key = 'supabase'
    WHERE token.claims->'aud' IN ('"authenticated"'::jsonb, '["authenticated"]'::jsonb)
      AND token.claims->>'role' = 'authenticated'
      AND coalesce(token.claims->>'is_anonymous', 'false') = 'false'
      AND CASE WHEN jsonb_typeof(token.claims->'exp') = 'number'
               THEN (token.claims->>'exp')::numeric > extract(epoch FROM now())
               ELSE false END
  )
  SELECT p.id
  FROM verified_context vc
  JOIN auth.sessions s ON s.id = vc.session_id AND s.user_id::text = vc.subject
  JOIN auth.users u ON u.id = s.user_id
  JOIN identity_private.logins l ON l.issuer_key = vc.key AND l.subject = vc.subject
  JOIN public.profiles p ON p.id = l.user_id
  WHERE s.oauth_client_id IS NULL
    AND (s.not_after IS NULL OR s.not_after > now())
    AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until <= now())
    AND l.retired_at IS NULL AND p.deleted_at IS NULL
    AND (p_include_inactive OR p.is_active)
$$;

REVOKE ALL ON FUNCTION identity_private.session_actor(boolean) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.get_my_actor_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT identity_private.session_actor(false) $$;

REVOKE ALL ON FUNCTION public.get_my_actor_id() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_my_actor_id() TO authenticated, service_role;

CREATE FUNCTION public.get_supabase_login_subject(p_user_id uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role();
  RETURN identity_private.supabase_subject(p_user_id);
END;
$$;

REVOKE ALL ON FUNCTION public.get_supabase_login_subject(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_supabase_login_subject(uuid) TO service_role;

ALTER TABLE identity_private.logins ADD COLUMN linked_by name;

CREATE FUNCTION identity_private.bind_verified_login(
  p_issuer text, p_subject text, p_user_id uuid, p_migration_evidence text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_key text;
  v_bound_user uuid;
BEGIN
  SELECT key INTO STRICT v_key FROM identity_private.issuers WHERE issuer = p_issuer;
  IF p_migration_evidence IS NULL OR p_migration_evidence <> btrim(p_migration_evidence)
     OR length(p_migration_evidence) NOT BETWEEN 1 AND 255
     OR (v_key = 'supabase' AND NOT coalesce(pg_input_is_valid(p_subject, 'uuid'), false)) THEN
    RAISE EXCEPTION 'Verified migration correspondence required' USING ERRCODE = '22023';
  END IF;

  IF v_key = 'supabase' AND p_subject IS DISTINCT FROM (p_subject::uuid)::text THEN
    RAISE EXCEPTION 'Expected a canonical Supabase subject' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.profiles
  WHERE id = p_user_id AND is_active AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account is not active' USING ERRCODE = '42501';
  END IF;

  INSERT INTO identity_private.logins (issuer_key, subject, user_id, migration_evidence, linked_by)
  VALUES (v_key, p_subject, p_user_id, p_migration_evidence, session_user)
  ON CONFLICT DO NOTHING;

  SELECT user_id INTO v_bound_user
  FROM identity_private.logins
  WHERE issuer_key = v_key AND subject = p_subject AND user_id = p_user_id
    AND migration_evidence = p_migration_evidence AND linked_by = session_user
    AND retired_at IS NULL;

  IF v_bound_user IS NULL THEN
    RAISE EXCEPTION 'Login or migration evidence is already associated' USING ERRCODE = '23505';
  END IF;
  RETURN v_bound_user;
END;
$$;

REVOKE ALL ON FUNCTION identity_private.bind_verified_login(text, text, uuid, text)
  FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION identity_private.bind_verified_login(text, text, uuid, text) IS
  'Database operator only. The caller must establish the migration authorization and verify the exact issuer, subject and account before calling. Retries are scoped to the same approved pair and target.';

-- replaces remember_signup from 20261227035000_record_external_login_bindings.sql
CREATE OR REPLACE FUNCTION identity_private.remember_signup() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF identity_private.user_for_supabase_subject(NEW.id) IS NOT NULL THEN
    RETURN NEW;
  END IF;
  INSERT INTO identity_private.logins (issuer_key, subject, user_id)
  VALUES ('supabase', NEW.id::text, NEW.id);
  RETURN NEW;
END;
$$;

-- replaces retire_supabase_login from 20261227035000_record_external_login_bindings.sql
CREATE OR REPLACE FUNCTION identity_private.retire_supabase_login() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE identity_private.logins
     SET retired_at = now()
   WHERE issuer_key = 'supabase' AND subject = OLD.id::text AND retired_at IS NULL;
  IF TG_OP = 'UPDATE' THEN RETURN NEW; END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER on_auth_user_soft_retire_binding
  BEFORE UPDATE OF deleted_at ON auth.users FOR EACH ROW
  WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
  EXECUTE FUNCTION identity_private.retire_supabase_login();

-- replaces admin_update_user_profile from 20261222192554_audit_changed_profile_fields_only.sql
CREATE OR REPLACE FUNCTION public.admin_update_user_profile(p_user_id uuid, p_first_name text DEFAULT NULL::text, p_last_name text DEFAULT NULL::text, p_avatar_url text DEFAULT NULL::text, p_clear_avatar boolean DEFAULT false, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor_id       uuid;
  v_before         public.profiles;
  v_after          public.profiles;
  v_changed_fields text[];
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_actor_id := public.get_my_actor_id();

  SELECT * INTO v_before
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_before.updated_at <> p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_updated_at', v_before.updated_at)::text;
  END IF;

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
  IF v_after.id IS NULL THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE = 'P0002', HINT = 'profile_update_no_rows';
  END IF;
  v_changed_fields := array_remove(ARRAY[
    CASE WHEN v_before.first_name IS DISTINCT FROM v_after.first_name THEN 'first_name' END,
    CASE WHEN v_before.last_name  IS DISTINCT FROM v_after.last_name  THEN 'last_name'  END,
    CASE WHEN v_before.avatar_url IS DISTINCT FROM v_after.avatar_url THEN 'avatar_url' END
  ], NULL);
  IF cardinality(v_changed_fields) > 0 THEN
    INSERT INTO public.audit_logs (
      user_id, action, entity_type, entity_id, after_data
    ) VALUES (
      v_actor_id,
      'user.profile_updated',
      'user',
      p_user_id::text,
      jsonb_build_object('changed_fields', v_changed_fields)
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
$function$;

-- replaces auto_create_profile from 20261224000753_open_an_organization_on_the_first_visit.sql
CREATE OR REPLACE FUNCTION public.auto_create_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF identity_private.user_for_supabase_subject(NEW.id) IS NOT NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.profiles (id, email, first_name, last_name, app_role, created_by, updated_by)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'last_name'), ''),
    'standard',
    NEW.id,
    NEW.id
  );

  RETURN NEW;

EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'auto_create_profile failed: user_id=% sqlstate=%', NEW.id, SQLSTATE;
  RAISE EXCEPTION 'Could not create the profile' USING ERRCODE = SQLSTATE;
END;
$function$;

-- replaces check_user_consent from 20261222205120_version_published_legal_pages.sql
CREATE OR REPLACE FUNCTION public.check_user_consent(p_document_type text, p_document_version text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF (SELECT public.get_my_actor_id()) IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.user_consents uc
    JOIN public.legal_page_versions v
      ON v.slug = CASE uc.document_type WHEN 'terms_of_service' THEN 'terms' ELSE 'privacy' END
      AND v.version::text = uc.document_version
    WHERE uc.user_id = (SELECT public.get_my_actor_id())
      AND uc.document_type = p_document_type
      AND uc.document_version = p_document_version
      AND uc.accepted = true
      AND uc.created_at >= v.published_at
  );
END;
$function$;

CREATE FUNCTION public.close_supabase_login_sessions(p_user_id uuid, p_expected_subject uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_subject uuid := identity_private.supabase_subject(p_user_id);
BEGIN
  PERFORM public.assert_internal_role();
  IF v_subject IS NULL OR v_subject IS DISTINCT FROM p_expected_subject THEN
    RAISE EXCEPTION 'Supabase login changed' USING ERRCODE = '22023';
  END IF;
  UPDATE auth.users SET encrypted_password = '' WHERE id = v_subject;
  UPDATE auth.users
  SET confirmation_token = '',
      recovery_token = '',
      email_change = '',
      email_change_token_current = '',
      email_change_token_new = '',
      email_change_confirm_status = 0,
      phone_change_token = '',
      reauthentication_token = ''
  WHERE id = v_subject;
  DELETE FROM auth.identities
  WHERE user_id = v_subject AND provider NOT IN ('email', 'phone');
  DELETE FROM auth.one_time_tokens WHERE user_id = v_subject;
  DELETE FROM auth.sessions WHERE user_id = v_subject;
END;
$function$;

REVOKE ALL ON FUNCTION public.close_supabase_login_sessions(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.close_supabase_login_sessions(uuid, uuid) TO service_role;

-- replaces close_user_sessions from 20261224225300_clear_the_password_after_admin_email_change.sql
CREATE OR REPLACE FUNCTION public.close_user_sessions(p_user_id uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$ SELECT public.close_supabase_login_sessions(p_user_id, p_user_id) $$;

-- replaces deactivate_user from 20261224155000_cancel_pending_codes_on_deactivation.sql
CREATE OR REPLACE FUNCTION public.deactivate_user(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_subject uuid;
  v_current_state record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  PERFORM public.lock_organizations_of(p_user_id);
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

  IF p_user_id = (SELECT public.get_my_actor_id()) THEN
    RAISE EXCEPTION 'Cannot deactivate yourself. Use account settings instead.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = false,
      deactivated_at  = now(),
      deactivated_by  = (SELECT public.get_my_actor_id()),
      updated_by      = (SELECT public.get_my_actor_id())
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  v_subject := identity_private.supabase_subject(p_user_id);
  UPDATE auth.users
  SET confirmation_token = '',
      recovery_token = '',
      email_change_token_current = '',
      email_change_token_new = '',
      phone_change_token = '',
      reauthentication_token = ''
  WHERE id = v_subject;
  DELETE FROM auth.one_time_tokens WHERE user_id = v_subject;
  DELETE FROM auth.sessions WHERE user_id = v_subject;

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    (SELECT public.get_my_actor_id()),
    'user.deactivated',
    'user',
    p_user_id::text,
    jsonb_build_object('is_active', true),
    jsonb_build_object('is_active', false)
  );

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$function$;

-- replaces get_admin_users from 20261223180000_let_a_person_belong_to_several_organizations.sql
CREATE OR REPLACE FUNCTION public.get_admin_users(p_page integer DEFAULT 1, p_page_size integer DEFAULT 20, p_search text DEFAULT ''::text, p_role text DEFAULT NULL::text, p_status text DEFAULT NULL::text, p_sort_by text DEFAULT 'created_at'::text, p_sort_dir text DEFAULT 'desc'::text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  WITH matching AS (
    SELECT p.id
    FROM public.profiles p
    WHERE p.deleted_at IS NULL
      AND (
        v_safe_search = '' OR (
          public.immutable_unaccent(p.first_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.last_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.email) ILIKE '%' || v_unaccent_search || '%'
          OR (v_is_uuid_search AND p.id = v_safe_search::uuid)
        )
      )
      AND (p_role IS NULL OR p.app_role = p_role)
      AND (
        p_status IS NULL
        OR (p_status = 'active' AND p.is_active = true)
        OR (p_status = 'deactivated' AND p.is_active = false)
      )
  ),
  counted AS (
    SELECT
      count(*) AS total,
      LEAST(p_page, GREATEST(CEIL(count(*)::numeric / p_page_size), 1))::int AS page
    FROM matching
  ),
  page_rows AS (
    SELECT
      p.id,
      p.email,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.app_role,
      p.is_active,
      p.created_at,
      p.updated_at,
      p.deactivated_at,
      au.last_sign_in_at,
      ua.last_active_at
    FROM matching
    JOIN public.profiles p ON p.id = matching.id
    LEFT JOIN auth.users au ON au.id = identity_private.supabase_subject(p.id)
    LEFT JOIN public.user_activity ua ON ua.user_id = p.id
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
    OFFSET (SELECT (page - 1)::bigint * p_page_size FROM counted)
  )
  SELECT
    (SELECT COALESCE(json_agg(row_to_json(page_rows)), '[]'::json) FROM page_rows),
    total,
    page
  INTO v_users, v_total, p_page
  FROM counted;

  v_max_page := GREATEST(CEIL(v_total::numeric / p_page_size), 1)::int;

  RETURN json_build_object(
    'data',        v_users,
    'total',       v_total,
    'page',        p_page,
    'page_size',   p_page_size,
    'total_pages', v_max_page
  );
END;
$function$;

-- replaces get_all_legal_pages from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.get_all_legal_pages()
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid      uuid;
  v_app_role text;
  v_result   json;
BEGIN
  v_uid := (SELECT public.get_my_actor_id());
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
$function$;

-- replaces get_leftover_uploads from 20261223045011_remove_avatars_no_profile_uses.sql
CREATE OR REPLACE FUNCTION public.get_leftover_uploads()
 RETURNS TABLE(bucket text, storage_path text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  RETURN QUERY
  SELECT o.bucket_id, o.name
  FROM storage.objects o
  LEFT JOIN (
    SELECT f.bucket, f.storage_path, bool_or(f.deleted_at IS NULL) AS is_live
    FROM public.user_files f
    GROUP BY f.bucket, f.storage_path
  ) file ON file.bucket = o.bucket_id AND file.storage_path = o.name
  LEFT JOIN public.profiles p ON p.id = CASE
    WHEN pg_input_is_valid(split_part(o.name, '/', 1), 'uuid') THEN split_part(o.name, '/', 1)::uuid END
  WHERE (
    o.bucket_id IN ('files', 'temp')
    AND COALESCE(NOT file.is_live, o.created_at < now() - INTERVAL '24 hours')
  ) OR (
    o.bucket_id = 'avatars'
    AND split_part(o.name, '/', 1) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    AND position(o.name IN COALESCE(p.avatar_url, '')) = 0
    AND o.created_at < now() - INTERVAL '24 hours'
  )
  ORDER BY o.created_at
  LIMIT 1000;
END;
$function$;

-- replaces get_my_profile from 20261223180000_let_a_person_belong_to_several_organizations.sql
CREATE OR REPLACE FUNCTION public.get_my_profile()
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_result json;
  v_user_id uuid := identity_private.session_actor(true);
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  SELECT json_build_object(
    'id',                      p.id,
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
    'updated_at',              p.updated_at
  ) INTO v_result
  FROM public.profiles p
  WHERE p.id = v_user_id
    AND p.deleted_at IS NULL;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$function$;

-- replaces is_active_user from 20261222173735_block_writes_from_deactivated_users.sql
CREATE OR REPLACE FUNCTION public.is_active_user()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT public.get_my_actor_id())
      AND is_active
      AND deactivated_at IS NULL
      AND deleted_at IS NULL
  )
$function$;

-- replaces is_admin from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT COALESCE(
    (SELECT app_role = 'admin'
     FROM public.profiles
     WHERE id = (SELECT public.get_my_actor_id())
       AND deleted_at IS NULL
       AND deactivated_at IS NULL),
    false
  )
$function$;

-- replaces my_memberships from 20261224000753_open_an_organization_on_the_first_visit.sql
CREATE OR REPLACE FUNCTION public.my_memberships()
 RETURNS TABLE(organization_id uuid, org_role text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT m.organization_id, m.org_role
  FROM public.organization_members m
  JOIN public.organizations o ON o.id = m.organization_id AND o.deleted_at IS NULL
  WHERE m.user_id = (SELECT public.get_my_actor_id())
    AND m.deleted_at IS NULL
    AND (SELECT public.is_active_user())
$function$;

CREATE FUNCTION identity_private.usable_supabase_subject(p_user_id uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.id FROM auth.users u
  WHERE u.id = identity_private.supabase_subject(p_user_id)
    AND u.confirmed_at IS NOT NULL
    AND (u.banned_until IS NULL OR u.banned_until <= now())
$$;
REVOKE ALL ON FUNCTION identity_private.usable_supabase_subject(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- replaces can_be_used from 20261224003324_invite_people_to_an_organization.sql
CREATE OR REPLACE FUNCTION public.can_be_used(p_invitation public.organization_invitations)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT p_invitation.accepted_at IS NULL
    AND p_invitation.revoked_at IS NULL
    AND p_invitation.expires_at > now()
    AND EXISTS (
      SELECT 1
      FROM public.organizations o
      JOIN public.organization_members inviter
        ON inviter.organization_id = o.id
       AND inviter.user_id = p_invitation.invited_by
       AND inviter.deleted_at IS NULL
       AND (inviter.org_role = 'owner' OR (inviter.org_role = 'admin' AND p_invitation.org_role <> 'owner'))
      JOIN public.profiles p ON p.id = inviter.user_id AND p.is_active AND p.deleted_at IS NULL
      WHERE o.id = p_invitation.organization_id AND o.deleted_at IS NULL
        AND identity_private.usable_supabase_subject(inviter.user_id) IS NOT NULL
    );
$function$;

-- replaces close_invitations_of_former_member from 20261224003324_invite_people_to_an_organization.sql
CREATE OR REPLACE FUNCTION public.close_invitations_of_former_member() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  UPDATE public.organization_invitations i
  SET revoked_at = now()
  FROM auth.users u
  WHERE u.id = identity_private.supabase_subject(NEW.user_id)
    AND u.email_confirmed_at IS NOT NULL
    AND i.email = lower(u.email)
    AND i.organization_id = NEW.organization_id
    AND i.accepted_at IS NULL
    AND i.revoked_at IS NULL;
  RETURN NULL;
END;
$function$;

-- replaces my_open_invitation from 20261224003324_invite_people_to_an_organization.sql
CREATE OR REPLACE FUNCTION public.my_open_invitation(p_code text)
 RETURNS organization_invitations
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid        uuid := public.require_active_user();
  v_invitation public.organization_invitations;
BEGIN
  SELECT i.* INTO v_invitation
  FROM public.organization_invitations i
  WHERE i.code_hash = sha256(convert_to(p_code, 'UTF8'))
    AND public.can_be_used(i)
    AND public.has_other_active_owner(i.organization_id, v_uid);

  IF v_invitation.id IS NULL THEN
    RAISE EXCEPTION 'This invitation no longer works' USING ERRCODE = 'INV01';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = identity_private.supabase_subject(v_uid) AND email_confirmed_at IS NOT NULL AND lower(email) = v_invitation.email
  ) THEN
    RAISE EXCEPTION 'This invitation is for another address' USING ERRCODE = 'INV02';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.organization_members
    WHERE organization_id = v_invitation.organization_id
      AND user_id = v_uid
      AND deleted_at >= v_invitation.created_at
  ) THEN
    RAISE EXCEPTION 'This invitation no longer works' USING ERRCODE = 'INV01';
  END IF;

  RETURN v_invitation;
END;
$function$;

-- replaces only_unlinks_deleted_users from 20261222173733_let_user_deletion_clear_references.sql
CREATE OR REPLACE FUNCTION public.only_unlinks_deleted_users(p_old jsonb, p_new jsonb, p_columns text[])
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT p_old <> p_new
    AND p_old - p_columns = p_new - p_columns
    AND NOT EXISTS (
      SELECT 1
      FROM pg_catalog.unnest(p_columns) AS changed(name)
      WHERE p_new ->> changed.name IS DISTINCT FROM p_old ->> changed.name
        AND (
          p_new ->> changed.name IS NOT NULL
          OR EXISTS (SELECT 1 FROM public.profiles WHERE id = (p_old ->> changed.name)::uuid)
        )
    )
$function$;

-- replaces reactivate_user from 20261223180000_let_a_person_belong_to_several_organizations.sql
CREATE OR REPLACE FUNCTION public.reactivate_user(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_current_state record;
  v_subject uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id = (SELECT public.get_my_actor_id()) THEN
    RAISE EXCEPTION 'Cannot reactivate yourself'
      USING ERRCODE = '42501';
  END IF;

  PERFORM public.lock_organizations_of(p_user_id);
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

  v_subject := identity_private.supabase_subject(p_user_id);
  PERFORM id FROM auth.users WHERE id = v_subject FOR UPDATE;
  DELETE FROM auth.sessions WHERE user_id = v_subject;

  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = true,
      deactivated_at  = NULL,
      deactivated_by  = NULL,
      updated_by      = (SELECT public.get_my_actor_id())
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    (SELECT public.get_my_actor_id()),
    'user.reactivated',
    'user',
    p_user_id::text,
    jsonb_build_object('is_active', false),
    jsonb_build_object('is_active', true)
  );

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$function$;

-- replaces record_auth_change from 20261222194515_record_password_and_email_changes.sql
CREATE OR REPLACE FUNCTION public.record_auth_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor_id uuid := identity_private.user_for_supabase_subject(NEW.id);
BEGIN
  IF v_actor_id IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.audit_logs (user_id, action, entity_type)
  VALUES (v_actor_id, TG_ARGV[0], 'auth');

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'record_auth_change failed for user % (SQLSTATE %)', NEW.id, SQLSTATE;
  RETURN NEW;
END;
$function$;

-- replaces record_sign_in from 20261222191839_record_sign_in_from_auth_sessions.sql
CREATE OR REPLACE FUNCTION public.record_sign_in()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor_id uuid := identity_private.user_for_supabase_subject(NEW.user_id);
BEGIN
  IF v_actor_id IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.audit_logs (user_id, action, entity_type)
  VALUES (v_actor_id, 'login', 'auth');

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'record_sign_in failed for user % (SQLSTATE %)', NEW.user_id, SQLSTATE;
  RETURN NEW;
END;
$function$;

-- replaces record_signup from 20261222205148_record_sign_up_when_the_email_is_confirmed.sql
CREATE OR REPLACE FUNCTION public.record_signup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor_id uuid := identity_private.user_for_supabase_subject(NEW.id);
BEGIN
  IF v_actor_id IS NULL THEN RETURN NEW; END IF;

  IF v_actor_id <> NEW.id AND NEW.email_confirmed_at IS NOT NULL AND NEW.email IS NOT NULL THEN
    PERFORM set_config('app.bypass_columns', 'email', true);
    UPDATE public.profiles SET email = NEW.email WHERE id = v_actor_id AND email IS DISTINCT FROM NEW.email;
    PERFORM set_config('app.bypass_columns', '', true);
  END IF;
  BEGIN
    INSERT INTO public.audit_logs (user_id, action, entity_type)
    SELECT v_actor_id, 'signup', 'auth'
    WHERE NOT EXISTS (
      SELECT 1 FROM public.audit_logs WHERE user_id = v_actor_id AND action = 'signup'
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE LOG 'record_signup failed for user % (SQLSTATE %)', NEW.id, SQLSTATE;
  END;

  RETURN NEW;
END;
$function$;

-- replaces remove_organization_member from 20261223180000_let_a_person_belong_to_several_organizations.sql
CREATE OR REPLACE FUNCTION public.remove_organization_member(p_org_id uuid, p_user_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id   uuid := (SELECT public.get_my_actor_id());
  v_leaves      boolean := p_user_id IS NOT DISTINCT FROM (SELECT public.get_my_actor_id());
  v_caller_role text;
  v_target_role text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  v_caller_role := public.lock_organization_as_member(p_org_id);
  IF NOT v_leaves AND v_caller_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  SELECT org_role INTO v_target_role
  FROM public.organization_members
  WHERE organization_id = p_org_id
    AND user_id = p_user_id
    AND deleted_at IS NULL;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF v_target_role = 'owner' THEN
    IF v_caller_role <> 'owner' THEN
      RAISE EXCEPTION 'Only owners can remove an owner' USING ERRCODE = '42501';
    END IF;
    IF NOT public.has_other_active_owner(p_org_id, p_user_id) THEN
      RAISE EXCEPTION 'The organization needs another active owner first' USING ERRCODE = 'ORG01';
    END IF;
  END IF;

  UPDATE public.organization_members
  SET deleted_at = now(),
      deleted_by = v_caller_id
  WHERE organization_id = p_org_id
    AND user_id = p_user_id
    AND deleted_at IS NULL;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (
    v_caller_id,
    CASE WHEN v_leaves THEN 'organization.member_left' ELSE 'organization.member_removed' END,
    'user',
    p_user_id::text,
    jsonb_build_object('org_role', v_target_role, 'org_id', p_org_id),
    NULL
  );

  RETURN json_build_object('id', p_user_id, 'organization_id', p_org_id);
END;
$function$;

-- replaces require_active_user from 20261222173735_block_writes_from_deactivated_users.sql
CREATE OR REPLACE FUNCTION public.require_active_user()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor_id uuid := public.get_my_actor_id();
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated or inactive' USING ERRCODE = '28000';
  END IF;
  RETURN v_actor_id;
END;
$function$;

-- replaces set_audit_user from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.set_audit_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by = COALESCE(NEW.created_by, (SELECT public.get_my_actor_id()));
    NEW.updated_by = COALESCE(NEW.updated_by, (SELECT public.get_my_actor_id()));
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.updated_by = COALESCE((SELECT public.get_my_actor_id()), NEW.updated_by);
  END IF;
  RETURN NEW;
END;
$function$;

-- replaces sync_profile_email from 20261222171200_sync_profile_email_from_auth.sql
CREATE OR REPLACE FUNCTION public.sync_profile_email()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM pg_catalog.set_config('app.bypass_columns', 'email', true);

  UPDATE public.profiles
  SET email = NEW.email
  WHERE id = identity_private.user_for_supabase_subject(NEW.id)
    AND email IS DISTINCT FROM NEW.email;

  PERFORM pg_catalog.set_config('app.bypass_columns', '', true);

  RETURN NEW;
END;
$function$;

-- replaces touch_user_activity from 20261222173735_block_writes_from_deactivated_users.sql
CREATE OR REPLACE FUNCTION public.touch_user_activity()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := public.get_my_actor_id();
BEGIN
  IF NOT public.is_active_user() THEN
    RETURN;
  END IF;

  INSERT INTO public.user_activity (user_id, last_active_at)
  VALUES (v_uid, now())
  ON CONFLICT (user_id) DO UPDATE
    SET last_active_at = now()
    WHERE public.user_activity.last_active_at < now() - interval '1 minute';
END;
$function$;

-- replaces update_member_role from 20261223180000_let_a_person_belong_to_several_organizations.sql
CREATE OR REPLACE FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id   uuid := (SELECT public.get_my_actor_id());
  v_caller_role text;
  v_target_role text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF p_new_role IS NULL OR p_new_role NOT IN ('owner', 'admin', 'member') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: owner, admin, member', p_new_role
      USING ERRCODE = '22023';
  END IF;

  v_caller_role := public.lock_organization_as_member(p_org_id);
  IF v_caller_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  SELECT m.org_role INTO v_target_role
  FROM public.organization_members m
  JOIN public.profiles p ON p.id = m.user_id AND p.deleted_at IS NULL
  WHERE m.organization_id = p_org_id
    AND m.user_id = p_user_id
    AND m.deleted_at IS NULL;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF v_caller_role <> 'owner' AND (p_new_role = 'owner' OR v_target_role = 'owner' OR p_user_id = v_caller_id) THEN
    RAISE EXCEPTION 'Only owners can change an owner or their own role' USING ERRCODE = '42501';
  END IF;

  IF v_target_role <> p_new_role THEN
    IF v_target_role = 'owner' AND NOT public.has_other_active_owner(p_org_id, p_user_id) THEN
      RAISE EXCEPTION 'The organization needs another active owner first' USING ERRCODE = 'ORG01';
    END IF;

    UPDATE public.organization_members
    SET org_role = p_new_role
    WHERE organization_id = p_org_id
      AND user_id = p_user_id
      AND deleted_at IS NULL;

    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
    VALUES (
      v_caller_id,
      'organization.member_role_changed',
      'user',
      p_user_id::text,
      jsonb_build_object('org_role', v_target_role, 'org_id', p_org_id),
      jsonb_build_object('org_role', p_new_role, 'org_id', p_org_id)
    );
  END IF;

  RETURN json_build_object('id', p_user_id, 'org_role', p_new_role, 'organization_id', p_org_id);
END;
$function$;

-- replaces update_notification_flag from 20261222204500_record_setting_changes_in_their_functions.sql
CREATE OR REPLACE FUNCTION public.update_notification_flag(p_key text, p_value boolean)
 RETURNS app_settings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
         updated_by = (SELECT public.get_my_actor_id())
   WHERE key = p_key
     AND deleted_at IS NULL
   RETURNING * INTO v_result;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Notification flag % not found. Run baseline seed.', p_key
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, after_data
  ) VALUES (
    (SELECT public.get_my_actor_id()),
    'setting.updated',
    'setting',
    v_result.key,
    jsonb_build_object('value', v_result.value)
  );

  RETURN v_result;
END;
$function$;

-- replaces update_organization_name from 20261224223301_drop_old_organization_columns.sql
CREATE OR REPLACE FUNCTION public.update_organization_name(p_org_id uuid, p_name text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_result json;
BEGIN
  IF public.lock_organization_as_member(p_org_id) NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Org admin access required' USING ERRCODE = '42501';
  END IF;

  p_name := NULLIF(TRIM(p_name), '');
  IF p_name IS NULL OR length(p_name) < 2 OR length(p_name) > 100 THEN
    RAISE EXCEPTION 'Organization name must be between 2 and 100 characters'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.organizations
  SET name = p_name,
      updated_at = now(),
      updated_by = (SELECT public.get_my_actor_id())
  WHERE id = p_org_id
    AND deleted_at IS NULL
  RETURNING json_build_object('id', id, 'name', name) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Organization not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$function$;

-- replaces update_user_app_role from 20261224152000_cancel_pending_codes_when_a_user_becomes_admin.sql
CREATE OR REPLACE FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_subject uuid;
  v_caller_id           uuid := (SELECT public.get_my_actor_id());
  v_target_current_role text;
  v_updated_at          timestamptz;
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

  SELECT app_role, updated_at INTO v_target_current_role, v_updated_at
  FROM public.profiles
  WHERE id = p_user_id AND deleted_at IS NULL
  FOR UPDATE;

  IF v_target_current_role IS NULL THEN
    RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_updated_at <> p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_updated_at', v_updated_at)::text;
  END IF;

  PERFORM set_config('app.bypass_columns', 'app_role', true);

  UPDATE public.profiles
  SET app_role   = p_new_role,
      updated_by = v_caller_id
  WHERE id = p_user_id AND deleted_at IS NULL
  RETURNING updated_at INTO v_updated_at;

  PERFORM set_config('app.bypass_columns', '', true);

  IF p_new_role = 'admin' THEN
    v_subject := identity_private.supabase_subject(p_user_id);
    UPDATE auth.users
    SET confirmation_token = '',
        recovery_token = '',
        email_change_token_current = '',
        email_change_token_new = '',
        phone_change_token = '',
        reauthentication_token = ''
    WHERE id = v_subject;
    DELETE FROM auth.one_time_tokens WHERE user_id = v_subject;
  END IF;

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    v_caller_id,
    'user.role_changed',
    'user',
    p_user_id::text,
    jsonb_build_object('app_role', v_target_current_role),
    jsonb_build_object('app_role', p_new_role)
  );

  RETURN json_build_object('id', p_user_id, 'app_role', p_new_role, 'updated_at', v_updated_at);
END;
$function$;

-- replaces upsert_app_setting from 20261222215134_refuse_first_save_over_an_existing_app_setting.sql
CREATE OR REPLACE FUNCTION public.upsert_app_setting(p_key text, p_value jsonb, p_description text DEFAULT NULL::text, p_value_type text DEFAULT 'string'::text, p_is_public boolean DEFAULT false, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS app_settings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_result public.app_settings;
  v_json_type text;
  v_current_updated_at timestamptz;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  IF p_key !~ '^[a-z][a-z0-9_]{1,63}$' THEN
    RAISE EXCEPTION 'Invalid setting key: must be 2-64 lowercase alphanumeric chars starting with a letter'
      USING ERRCODE = '22023';
  END IF;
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
      NULL;
    ELSE
      RAISE EXCEPTION 'Invalid value_type: must be string, integer, boolean, or json'
        USING ERRCODE = '22023';
  END CASE;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('app_settings:' || p_key, 0));

  SELECT updated_at INTO v_current_updated_at
  FROM public.app_settings
  WHERE key = p_key AND deleted_at IS NULL
  FOR UPDATE;

  IF v_current_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_updated_at', v_current_updated_at)::text;
  END IF;

  INSERT INTO public.app_settings (key, value, description, value_type, is_public, created_by, updated_by)
  VALUES (p_key, p_value, p_description, p_value_type, p_is_public, (SELECT public.get_my_actor_id()), (SELECT public.get_my_actor_id()))
  ON CONFLICT (key)
  DO UPDATE SET
    value       = EXCLUDED.value,
    description = COALESCE(EXCLUDED.description, app_settings.description),
    value_type  = EXCLUDED.value_type,
    is_public   = EXCLUDED.is_public,
    updated_at  = now(),
    updated_by  = (SELECT public.get_my_actor_id()),
    deleted_at  = NULL,
    deleted_by  = NULL
  RETURNING * INTO v_result;

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, after_data
  ) VALUES (
    (SELECT public.get_my_actor_id()),
    'setting.updated',
    'setting',
    v_result.key,
    jsonb_build_object('value', v_result.value, 'isPublic', v_result.is_public)
  );

  RETURN v_result;
END;
$function$;

-- replaces upsert_legal_page from 20261222211825_refuse_first_save_over_an_existing_legal_page.sql
CREATE OR REPLACE FUNCTION public.upsert_legal_page(p_slug text, p_title text, p_content_html text, p_is_published boolean, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_actor_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid           uuid;
  v_app_role      text;
  v_result        json;
  v_current_updated_at timestamptz;
BEGIN
  IF p_actor_id IS NOT NULL AND (SELECT auth.role()) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'p_actor_id can only be set by service_role callers'
      USING ERRCODE = '42501';
  END IF;

  v_uid := COALESCE(p_actor_id, (SELECT public.get_my_actor_id()));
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

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('legal_pages:' || p_slug, 0));

  SELECT updated_at INTO v_current_updated_at
    FROM public.legal_pages
   WHERE slug = p_slug AND deleted_at IS NULL
   FOR UPDATE;

  IF v_current_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object(
              'current_updated_at', v_current_updated_at
            )::text;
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
$function$;

-- replaces has_other_active_owner from 20261223180000_let_a_person_belong_to_several_organizations.sql
CREATE OR REPLACE FUNCTION public.has_other_active_owner(p_org_id uuid, p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.organization_id = p_org_id
      AND m.user_id <> p_user_id
      AND m.org_role = 'owner'
      AND m.deleted_at IS NULL
      AND p.is_active
      AND p.deactivated_at IS NULL
      AND p.deleted_at IS NULL
      AND identity_private.usable_supabase_subject(p.id) IS NOT NULL
  )
$function$;

-- replaces is_last_active_admin from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.is_last_active_admin(p_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_admin_count int;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id AND app_role = 'admin' AND deleted_at IS NULL
      AND identity_private.usable_supabase_subject(id) IS NOT NULL
  ) THEN
    RETURN false;
  END IF;

  PERFORM id FROM public.profiles
  WHERE app_role = 'admin'
    AND is_active = true
    AND deleted_at IS NULL
  FOR UPDATE;

  SELECT count(*) INTO v_admin_count
  FROM public.profiles
  WHERE app_role = 'admin'
    AND is_active = true
    AND deleted_at IS NULL
    AND identity_private.usable_supabase_subject(id) IS NOT NULL;

  RETURN v_admin_count <= 1;
END;
$function$;

-- replaces keep_organization_owner from 20261223180000_let_a_person_belong_to_several_organizations.sql
CREATE OR REPLACE FUNCTION public.keep_organization_owner()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_goes_for_good boolean := TG_OP = 'DELETE' OR NEW.deleted_at IS NOT NULL;
BEGIN
  PERFORM public.lock_organizations_of(OLD.id);

  IF EXISTS (
    SELECT 1
    FROM public.organization_members mine
    CROSS JOIN LATERAL (
      SELECT count(*) AS members,
             count(*) FILTER (WHERE p.deactivated_at IS NULL) AS active_members,
             count(*) FILTER (WHERE p.deactivated_at IS NULL AND m.org_role = 'owner'
               AND identity_private.usable_supabase_subject(p.id) IS NOT NULL) AS active_owners
      FROM public.organization_members m
      JOIN public.profiles p ON p.id = m.user_id AND p.deleted_at IS NULL
      WHERE m.organization_id = mine.organization_id
        AND m.user_id <> OLD.id
        AND m.deleted_at IS NULL
    ) others
    WHERE mine.user_id = OLD.id
      AND mine.org_role = 'owner'
      AND mine.deleted_at IS NULL
      AND others.active_owners = 0
      AND (
        (OLD.deactivated_at IS NULL AND others.active_members > 0)
        OR (v_goes_for_good AND others.members > 0)
      )
  ) THEN
    RAISE EXCEPTION 'The organization still has members and this is its only owner'
      USING ERRCODE = 'ORG01';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

-- replaces invite_to_organization from 20261224003324_invite_people_to_an_organization.sql
CREATE OR REPLACE FUNCTION public.invite_to_organization(p_org_id uuid, p_email text, p_org_role text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  c_hourly_sends                    constant int := 20;
  c_daily_sends_to_address          constant int := 3;
  c_daily_sends_to_address_from_all constant int := 10;
  v_caller_id   uuid := public.require_active_user();
  v_caller_role text := public.lock_organization_to_invite(p_org_id);
  v_email       text := lower(trim(p_email));
  v_code        text := encode(extensions.gen_random_bytes(32), 'hex');
  v_pending     public.organization_invitations;
  v_invitation  public.organization_invitations;
  v_sends_today int;
  v_sends_today_from_all int;
BEGIN
  SELECT * INTO v_pending
  FROM public.organization_invitations
  WHERE organization_id = p_org_id AND email = v_email AND accepted_at IS NULL AND revoked_at IS NULL;

  IF 'owner' IN (p_org_role, v_pending.org_role) AND v_caller_role <> 'owner' THEN
    RAISE EXCEPTION 'Only owners can invite an owner' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.organization_members m
    JOIN public.profiles p ON p.id = m.user_id AND p.is_active AND p.deleted_at IS NULL
    JOIN auth.users u ON u.id = identity_private.supabase_subject(m.user_id)
    WHERE m.organization_id = p_org_id AND m.deleted_at IS NULL
      AND u.email_confirmed_at IS NOT NULL AND lower(u.email) = v_email
  ) THEN
    RAISE EXCEPTION 'This person is already a member' USING ERRCODE = 'INV03';
  END IF;

  IF (
    SELECT count(*)
    FROM public.organization_invitations
    WHERE organization_id = p_org_id AND created_at > now() - interval '1 hour'
  ) >= c_hourly_sends THEN
    RAISE EXCEPTION 'Too many invitations' USING ERRCODE = 'INV04';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('invitation:' || v_email, 0));
  SELECT count(*) FILTER (WHERE organization_id = p_org_id), count(*)
  INTO v_sends_today, v_sends_today_from_all
  FROM public.organization_invitations
  WHERE email = v_email AND created_at > now() - interval '1 day';
  IF v_sends_today >= c_daily_sends_to_address
    OR v_sends_today_from_all >= c_daily_sends_to_address_from_all THEN
    RAISE EXCEPTION 'Too many invitations to this address' USING ERRCODE = 'INV05';
  END IF;

  UPDATE public.organization_invitations SET revoked_at = now() WHERE id = v_pending.id;

  INSERT INTO public.organization_invitations
    (organization_id, email, org_role, invited_by, code_hash, expires_at, created_at)
  VALUES
    (p_org_id, v_email, p_org_role, v_caller_id, sha256(convert_to(v_code, 'UTF8')), now() + interval '7 days', clock_timestamp())
  RETURNING * INTO v_invitation;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (
    v_caller_id,
    'organization.invitation_created',
    'organization',
    p_org_id::text,
    NULL,
    jsonb_build_object('invitation_id', v_invitation.id, 'org_role', p_org_role)
  );

  RETURN json_build_object(
    'id', v_invitation.id,
    'email', v_email,
    'code', v_code,
    'expires_at', v_invitation.expires_at,
    'organization_name', (SELECT name FROM public.organizations WHERE id = p_org_id)
  );
EXCEPTION WHEN check_violation OR not_null_violation THEN
  RAISE EXCEPTION 'Invalid email or role' USING ERRCODE = '22023';
END;
$function$;

ALTER TABLE public.app_settings DROP CONSTRAINT app_settings_created_by_fkey,
  ADD CONSTRAINT app_settings_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.app_settings DROP CONSTRAINT app_settings_deleted_by_fkey,
  ADD CONSTRAINT app_settings_deleted_by_fkey FOREIGN KEY (deleted_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.app_settings DROP CONSTRAINT app_settings_updated_by_fkey,
  ADD CONSTRAINT app_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.analytics_events DROP CONSTRAINT analytics_events_user_id_fkey,
  ADD CONSTRAINT analytics_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.email_logs DROP CONSTRAINT email_logs_user_id_fkey,
  ADD CONSTRAINT email_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.legal_pages DROP CONSTRAINT legal_pages_created_by_fkey,
  ADD CONSTRAINT legal_pages_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.legal_pages DROP CONSTRAINT legal_pages_deleted_by_fkey,
  ADD CONSTRAINT legal_pages_deleted_by_fkey FOREIGN KEY (deleted_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.legal_pages DROP CONSTRAINT legal_pages_updated_by_fkey,
  ADD CONSTRAINT legal_pages_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.organizations DROP CONSTRAINT organizations_created_by_fkey,
  ADD CONSTRAINT organizations_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.organizations DROP CONSTRAINT organizations_deleted_by_fkey,
  ADD CONSTRAINT organizations_deleted_by_fkey FOREIGN KEY (deleted_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.organizations DROP CONSTRAINT organizations_updated_by_fkey,
  ADD CONSTRAINT organizations_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.profiles DROP CONSTRAINT profiles_new_created_by_fkey,
  ADD CONSTRAINT profiles_new_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.profiles DROP CONSTRAINT profiles_new_deactivated_by_fkey,
  ADD CONSTRAINT profiles_new_deactivated_by_fkey FOREIGN KEY (deactivated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.profiles DROP CONSTRAINT profiles_new_deleted_by_fkey,
  ADD CONSTRAINT profiles_new_deleted_by_fkey FOREIGN KEY (deleted_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.profiles DROP CONSTRAINT profiles_new_id_fkey;
ALTER TABLE public.profiles DROP CONSTRAINT profiles_new_updated_by_fkey,
  ADD CONSTRAINT profiles_new_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.user_activity DROP CONSTRAINT user_activity_user_id_fkey,
  ADD CONSTRAINT user_activity_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.user_consents DROP CONSTRAINT user_consents_created_by_fkey,
  ADD CONSTRAINT user_consents_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.user_consents DROP CONSTRAINT user_consents_user_id_fkey,
  ADD CONSTRAINT user_consents_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.user_files DROP CONSTRAINT user_files_created_by_fkey,
  ADD CONSTRAINT user_files_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.user_files DROP CONSTRAINT user_files_deleted_by_fkey,
  ADD CONSTRAINT user_files_deleted_by_fkey FOREIGN KEY (deleted_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.user_files DROP CONSTRAINT user_files_updated_by_fkey,
  ADD CONSTRAINT user_files_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.user_files DROP CONSTRAINT user_files_user_id_fkey,
  ADD CONSTRAINT user_files_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.legal_page_versions DROP CONSTRAINT legal_page_versions_published_by_fkey,
  ADD CONSTRAINT legal_page_versions_published_by_fkey FOREIGN KEY (published_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.organization_members DROP CONSTRAINT organization_members_deleted_by_fkey,
  ADD CONSTRAINT organization_members_deleted_by_fkey FOREIGN KEY (deleted_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

DROP INDEX public.idx_profiles_email;
CREATE INDEX idx_profiles_email ON public.profiles (email);

ALTER POLICY "profiles_select" ON public.profiles
  USING (((id = ( SELECT public.get_my_actor_id())) AND (deleted_at IS NULL)));
ALTER POLICY "users_read_own_consents" ON public.user_consents
  USING ((( SELECT public.get_my_actor_id()) = user_id));
ALTER POLICY "user_files_select" ON public.user_files
  USING (((user_id = ( SELECT public.get_my_actor_id())) AND (deleted_at IS NULL) AND ( SELECT is_active_user() AS is_active_user)));
ALTER POLICY "Profile topic owner only" ON realtime.messages
  USING ((realtime.topic() = (('user:'::text || (( SELECT public.get_my_actor_id()))::text) || ':profile'::text)));
ALTER POLICY "User or admin can delete avatar" ON storage.objects
  USING (((bucket_id = 'avatars'::text) AND ( SELECT is_active_user() AS is_active_user) AND (((storage.foldername(name))[1] = (( SELECT public.get_my_actor_id()))::text) OR ( SELECT is_admin() AS is_admin))));
ALTER POLICY "User or admin can list avatars" ON storage.objects
  USING (((bucket_id = 'avatars'::text) AND ( SELECT is_active_user() AS is_active_user) AND (((storage.foldername(name))[1] = (( SELECT public.get_my_actor_id()))::text) OR ( SELECT is_admin() AS is_admin))));
ALTER POLICY "User or admin can update avatar" ON storage.objects
  USING (((bucket_id = 'avatars'::text) AND ( SELECT is_active_user() AS is_active_user) AND (((storage.foldername(name))[1] = (( SELECT public.get_my_actor_id()))::text) OR ( SELECT is_admin() AS is_admin))))
  WITH CHECK (((bucket_id = 'avatars'::text) AND ( SELECT is_active_user() AS is_active_user) AND (((storage.foldername(name))[1] = (( SELECT public.get_my_actor_id()))::text) OR ( SELECT is_admin() AS is_admin))));
ALTER POLICY "User or admin can upload avatar" ON storage.objects
  WITH CHECK (((bucket_id = 'avatars'::text) AND ( SELECT is_active_user() AS is_active_user) AND (((storage.foldername(name))[1] = (( SELECT public.get_my_actor_id()))::text) OR ( SELECT is_admin() AS is_admin))));
ALTER POLICY "files_select" ON storage.objects
  USING (((bucket_id = 'files'::text) AND ((storage.foldername(name))[1] = (( SELECT public.get_my_actor_id()))::text) AND ( SELECT is_active_user() AS is_active_user)));
ALTER POLICY "temp_select" ON storage.objects
  USING (((bucket_id = 'temp'::text) AND ((storage.foldername(name))[1] = (( SELECT public.get_my_actor_id()))::text) AND ( SELECT is_active_user() AS is_active_user)));

COMMENT ON FUNCTION public.get_my_profile() IS
  'Loads the profile for the current verified login. A still-valid session can read its own inactive state for sign-in feedback.';
COMMENT ON FUNCTION public.get_leftover_uploads() IS
  'Finds expired orphan uploads and avatars no longer referenced by their app profile. Removing a login does not unreference an avatar.';
COMMENT ON FUNCTION public.close_user_sessions(uuid) IS
  'Legacy email cleanup for accounts whose Supabase subject still equals their app UUID.';
COMMENT ON FUNCTION public.close_supabase_login_sessions(uuid, uuid) IS
  'Revokes credentials after an administrator changes the address on the expected Supabase subject.';
COMMENT ON FUNCTION public.deactivate_user(uuid) IS
  'Pauses the app account and cancels its current Supabase sessions and outstanding codes. Reactivation requires a new session.';

COMMIT;
