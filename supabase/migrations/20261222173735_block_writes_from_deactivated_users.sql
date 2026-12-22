DO $$
BEGIN
  PERFORM pg_catalog.set_config('app.bypass_columns', 'is_active,deactivated_at', true);

  UPDATE public.profiles
  SET is_active = false, deactivated_at = COALESCE(deactivated_at, now())
  WHERE is_active <> (deactivated_at IS NULL);

  PERFORM pg_catalog.set_config('app.bypass_columns', '', true);
END $$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_active_state_agrees CHECK (is_active = (deactivated_at IS NULL));

CREATE FUNCTION public.is_active_user()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND is_active
      AND deactivated_at IS NULL
      AND deleted_at IS NULL
  )
$function$;

REVOKE ALL ON FUNCTION public.is_active_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated;

CREATE FUNCTION public.require_active_user()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Account is deactivated' USING ERRCODE = '28000';
  END IF;

  RETURN (SELECT auth.uid());
END;
$function$;

REVOKE ALL ON FUNCTION public.require_active_user() FROM PUBLIC, anon, authenticated, service_role;

-- replaces create_user_file from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.create_user_file(p_bucket text, p_storage_path text, p_file_name text, p_file_size bigint, p_mime_type text, p_entity_type text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid     uuid;
  v_file_id uuid;
BEGIN
  v_uid := public.require_active_user();

  IF p_bucket IS NULL OR length(trim(p_bucket)) = 0 THEN
    RAISE EXCEPTION 'bucket is required'
      USING ERRCODE = '22023';
  END IF;
  IF p_storage_path IS NULL OR length(trim(p_storage_path)) = 0 THEN
    RAISE EXCEPTION 'storage_path is required'
      USING ERRCODE = '22023';
  END IF;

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
$function$;

-- replaces confirm_user_file from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.confirm_user_file(p_file_id uuid, p_entity_type text, p_entity_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid          uuid;
  v_owner        uuid;
  v_confirmed    boolean;
  v_existing_et  text;
  v_existing_eid uuid;
BEGIN
  v_uid := public.require_active_user();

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

  IF v_confirmed = true
     AND v_existing_et = p_entity_type
     AND v_existing_eid IS NOT DISTINCT FROM p_entity_id
  THEN
    RETURN json_build_object('confirmed', true, 'was_idempotent', true);
  END IF;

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
$function$;

-- replaces soft_delete_user_file from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.soft_delete_user_file(p_file_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid     uuid;
  v_bucket  text;
  v_path    text;
BEGIN
  v_uid := public.require_active_user();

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
$function$;

-- replaces update_my_profile from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.update_my_profile(p_first_name text DEFAULT NULL::text, p_last_name text DEFAULT NULL::text, p_avatar_url text DEFAULT NULL::text, p_timezone text DEFAULT NULL::text, p_theme_preference text DEFAULT NULL::text, p_clear_first_name boolean DEFAULT false, p_clear_last_name boolean DEFAULT false, p_clear_avatar_url boolean DEFAULT false, p_clear_timezone boolean DEFAULT false)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid    uuid;
  v_result json;
BEGIN
  v_uid := public.require_active_user();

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
    IF p_avatar_url LIKE '%://%' OR position('/' in p_avatar_url) = 0 THEN
      RAISE EXCEPTION 'avatar_url must be a storage path (e.g., uuid/avatar.webp), not a full URL'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  IF p_theme_preference IS NOT NULL AND p_theme_preference NOT IN ('light', 'dark', 'system') THEN
    RAISE EXCEPTION 'theme_preference must be one of: light, dark, system'
      USING ERRCODE = '22023';
  END IF;

  PERFORM 1
  FROM public.organizations
  WHERE id = (SELECT organization_id FROM public.profiles WHERE id = v_uid)
  FOR NO KEY UPDATE;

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
$function$;

-- replaces log_storage_integration from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.log_storage_integration(p_operation text, p_success boolean, p_status_code integer DEFAULT NULL::integer, p_duration_ms integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := public.require_active_user();

  IF p_operation IS NULL OR p_operation NOT IN ('avatar_upload') THEN
    RAISE EXCEPTION 'Invalid storage operation: %', coalesce(p_operation, '<null>')
      USING ERRCODE = '22023';
  END IF;

  IF p_success IS NULL THEN
    RAISE EXCEPTION 'p_success is required' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.integration_logs
    (service, direction, status_code, request_summary, response_summary, duration_ms)
  VALUES (
    'supabase-storage',
    'outbound',
    CASE WHEN p_status_code BETWEEN 100 AND 599 THEN p_status_code ELSE NULL END,
    p_operation || ' uid=' || v_uid::text,
    CASE WHEN p_success THEN 'success' ELSE 'error' END,
    CASE WHEN p_duration_ms BETWEEN 0 AND 600000 THEN p_duration_ms ELSE NULL END
  );
END;
$function$;

-- replaces record_consent from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.record_consent(p_document_type text, p_document_version text, p_ip_address inet DEFAULT NULL::inet, p_user_agent text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.require_active_user();

  IF p_document_type NOT IN ('terms_of_service', 'privacy_policy') THEN
    RAISE EXCEPTION 'Invalid document_type: must be terms_of_service or privacy_policy'
      USING ERRCODE = '22023';
  END IF;

  IF p_document_version IS NULL OR length(trim(p_document_version)) = 0 THEN
    RAISE EXCEPTION 'document_version must not be empty'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.user_consents (user_id, document_type, document_version, ip_address, user_agent, created_by)
  VALUES ((SELECT auth.uid()), p_document_type, p_document_version, p_ip_address, p_user_agent, (SELECT auth.uid()));
END;
$function$;

-- replaces touch_user_activity from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.touch_user_activity()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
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

DROP POLICY "User or admin can upload avatar" ON storage.objects;
CREATE POLICY "User or admin can upload avatar" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (SELECT public.is_active_user())
    AND ((storage.foldername(name))[1] = (SELECT auth.uid())::text OR (SELECT public.is_admin())));

DROP POLICY "User or admin can update avatar" ON storage.objects;
CREATE POLICY "User or admin can update avatar" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (SELECT public.is_active_user())
    AND ((storage.foldername(name))[1] = (SELECT auth.uid())::text OR (SELECT public.is_admin())))
  WITH CHECK (bucket_id = 'avatars' AND (SELECT public.is_active_user())
    AND ((storage.foldername(name))[1] = (SELECT auth.uid())::text OR (SELECT public.is_admin())));

DROP POLICY "User or admin can delete avatar" ON storage.objects;
CREATE POLICY "User or admin can delete avatar" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (SELECT public.is_active_user())
    AND ((storage.foldername(name))[1] = (SELECT auth.uid())::text OR (SELECT public.is_admin())));

DROP POLICY "Admins can upload app assets" ON storage.objects;
CREATE POLICY "Admins can upload app assets" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'app-assets' AND (SELECT public.is_admin()));

DROP POLICY "Admins can update app assets" ON storage.objects;
CREATE POLICY "Admins can update app assets" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'app-assets' AND (SELECT public.is_admin()))
  WITH CHECK (bucket_id = 'app-assets' AND (SELECT public.is_admin()));

DROP POLICY "Admins can delete app assets" ON storage.objects;
CREATE POLICY "Admins can delete app assets" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'app-assets' AND (SELECT public.is_admin()));
