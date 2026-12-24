-- replaces my_memberships from 20261223180000_let_a_person_belong_to_several_organizations.sql
CREATE OR REPLACE FUNCTION public.my_memberships()
 RETURNS TABLE (organization_id uuid, org_role text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT m.organization_id, m.org_role
  FROM public.organization_members m
  JOIN public.organizations o ON o.id = m.organization_id AND o.deleted_at IS NULL
  WHERE m.user_id = (SELECT auth.uid())
    AND m.deleted_at IS NULL
    AND (SELECT public.is_active_user())
$function$;

CREATE FUNCTION public.open_my_organization(p_last_visited uuid DEFAULT NULL)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid    uuid := public.require_active_user();
  v_org_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = v_uid) THEN
    PERFORM 1 FROM public.profiles WHERE id = v_uid FOR UPDATE;
    PERFORM public.require_active_user();

    IF NOT EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = v_uid) THEN
      INSERT INTO public.organizations (name, slug, created_by, updated_by)
      SELECT
        LEFT(COALESCE(NULLIF(TRIM(first_name), ''), split_part(email, '@', 1)), 85) || '''s organization',
        'org-' || gen_random_uuid()::text,
        id,
        id
      FROM public.profiles
      WHERE id = v_uid
      RETURNING id INTO v_org_id;

      INSERT INTO public.organization_members (organization_id, user_id, org_role)
      VALUES (v_org_id, v_uid, 'owner');
    END IF;
  END IF;

  RETURN (
    SELECT o.id
    FROM public.my_memberships() mine
    JOIN public.organizations o ON o.id = mine.organization_id
    ORDER BY o.id IS NOT DISTINCT FROM p_last_visited DESC, o.created_at, o.id
    LIMIT 1
  );
END;
$function$;

COMMENT ON FUNCTION public.open_my_organization(uuid) IS 'The Organization to land on: the last one visited while the caller still belongs to it, else the oldest of theirs. Creates an own one only for a person who never had a Membership, so whoever left them all gets null.';

REVOKE ALL ON FUNCTION public.open_my_organization(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.open_my_organization(uuid) TO authenticated, service_role;

-- replaces auto_create_profile from 20261223180000_let_a_person_belong_to_several_organizations.sql
CREATE OR REPLACE FUNCTION "public"."auto_create_profile"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id) THEN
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
$$;

COMMENT ON FUNCTION public.auto_create_profile() IS 'Creates the Profile of a new account. The Organization comes later, from open_my_organization() on the first visit, so a person who was invited does not get an extra one.';

-- replaces update_my_profile from 20261223180000_let_a_person_belong_to_several_organizations.sql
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
    'updated_at',              updated_at
  ) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$function$;

COMMENT ON FUNCTION public.update_my_profile(text, text, text, text, text, boolean, boolean, boolean, boolean) IS 'Updates the caller''s own profile.';

-- replaces get_organization_members from 20261223180000_let_a_person_belong_to_several_organizations.sql
CREATE OR REPLACE FUNCTION public.get_organization_members(p_org_id uuid, p_page integer DEFAULT 1, p_page_size integer DEFAULT 20, p_search text DEFAULT ''::text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_total       bigint;
  v_members     json;
  v_max_page    int;
  v_safe_search text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.my_memberships() WHERE organization_id = p_org_id) THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  p_page      := GREATEST(p_page, 1);
  p_page_size := GREATEST(LEAST(p_page_size, 100), 1);

  v_safe_search := public.immutable_unaccent(TRIM(p_search));
  v_safe_search := replace(replace(replace(v_safe_search, '\', '\\'), '%', '\%'), '_', '\_');

  WITH matching AS (
    SELECT pr.id, m.org_role
    FROM public.organization_members m
    JOIN public.profiles pr ON pr.id = m.user_id
    WHERE m.organization_id = p_org_id
      AND m.deleted_at IS NULL
      AND pr.deleted_at IS NULL
      AND pr.deactivated_at IS NULL
      AND (
        v_safe_search = '' OR (
          public.immutable_unaccent(pr.first_name) ILIKE '%' || v_safe_search || '%'
          OR public.immutable_unaccent(pr.last_name) ILIKE '%' || v_safe_search || '%'
          OR public.immutable_unaccent(pr.email) ILIKE '%' || v_safe_search || '%'
        )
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
      pr.id,
      pr.email,
      pr.first_name,
      pr.last_name,
      pr.avatar_url,
      pr.is_active,
      pr.created_at,
      matching.org_role
    FROM matching
    JOIN public.profiles pr ON pr.id = matching.id
    ORDER BY pr.email
    LIMIT p_page_size
    OFFSET (SELECT (page - 1)::bigint * p_page_size FROM counted)
  )
  SELECT
    (SELECT COALESCE(json_agg(row_to_json(page_rows) ORDER BY page_rows.email), '[]'::json) FROM page_rows),
    total,
    page
  INTO v_members, v_total, p_page
  FROM counted;

  v_max_page := GREATEST(CEIL(v_total::numeric / p_page_size), 1)::int;

  RETURN json_build_object(
    'data',        v_members,
    'total',       v_total,
    'page',        p_page,
    'page_size',   p_page_size,
    'total_pages', v_max_page
  );
END;
$function$;
