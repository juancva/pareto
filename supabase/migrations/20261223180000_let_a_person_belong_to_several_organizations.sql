BEGIN;

LOCK TABLE public.organizations, public.profiles IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE public.organization_members (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  org_role        text NOT NULL CONSTRAINT organization_members_org_role_check CHECK (org_role IN ('owner', 'admin', 'member')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz,
  deleted_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT organization_members_deleted_by_needs_deleted_at CHECK (deleted_by IS NULL OR deleted_at IS NOT NULL)
);

COMMENT ON TABLE public.organization_members IS 'One row per person and Organization, with one Org Role. A closed Membership keeps its row with deleted_at; coming back creates another. RLS: SELECT for current members through my_memberships(). Writes only through functions (ADR-0140).';

CREATE UNIQUE INDEX organization_members_one_current ON public.organization_members (organization_id, user_id) WHERE deleted_at IS NULL;
CREATE INDEX organization_members_user_id ON public.organization_members (user_id);

ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members FORCE ROW LEVEL SECURITY;

INSERT INTO public.organization_members (organization_id, user_id, org_role, created_at, deleted_at, deleted_by)
SELECT organization_id, id, org_role, created_at, deleted_at, CASE WHEN deleted_at IS NOT NULL THEN deleted_by END
FROM public.profiles
WHERE organization_id IS NOT NULL;

CREATE FUNCTION public.my_memberships()
 RETURNS TABLE (organization_id uuid, org_role text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT m.organization_id, m.org_role
  FROM public.organization_members m
  WHERE m.user_id = (SELECT auth.uid())
    AND m.deleted_at IS NULL
    AND (SELECT public.is_active_user())
$function$;

COMMENT ON FUNCTION public.my_memberships() IS 'The caller''s current Memberships, or none for a deactivated person. The only place that decides access to an Organization. A policy uses organization_id IN (SELECT organization_id FROM public.my_memberships()), which runs once per query and not once per row.';

-- replaces is_org_admin from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.is_org_admin(p_org_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.my_memberships()
    WHERE organization_id = p_org_id AND org_role IN ('owner', 'admin')
  )
$function$;

CREATE FUNCTION public.lock_organization_as_member(p_org_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_org_role text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.my_memberships() WHERE organization_id = p_org_id) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM public.organizations WHERE id = p_org_id FOR NO KEY UPDATE;

  SELECT org_role INTO v_org_role FROM public.my_memberships() WHERE organization_id = p_org_id;
  IF v_org_role IS NULL THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  RETURN v_org_role;
END;
$function$;

COMMENT ON FUNCTION public.lock_organization_as_member(uuid) IS 'Returns the caller''s Org Role as it is after the lock, or refuses. The Membership may have closed while this waited, so it is read again.';

CREATE FUNCTION public.lock_organizations_of(p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM 1
  FROM public.organizations
  WHERE id IN (
    SELECT organization_id
    FROM public.organization_members
    WHERE user_id = p_user_id AND deleted_at IS NULL
  )
  ORDER BY id
  FOR NO KEY UPDATE;
END;
$function$;

COMMENT ON FUNCTION public.lock_organizations_of(uuid) IS 'In id order, so two calls that share several Organizations wait for each other instead of deadlocking. Call it before locking a profile.';

REVOKE ALL ON FUNCTION public.my_memberships() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_memberships() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.lock_organization_as_member(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lock_organizations_of(uuid) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON TABLE public.organization_members FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.organization_members TO authenticated;
GRANT ALL ON TABLE public.organization_members TO service_role;

CREATE POLICY organization_members_select ON public.organization_members
  FOR SELECT TO authenticated
  USING (deleted_at IS NULL AND organization_id IN (SELECT organization_id FROM public.my_memberships()));

DROP POLICY organizations_select ON public.organizations;
CREATE POLICY organizations_select ON public.organizations
  FOR SELECT TO authenticated
  USING (deleted_at IS NULL AND id IN (SELECT organization_id FROM public.my_memberships()));

COMMENT ON COLUMN public.profiles.organization_id IS 'No longer read or written: see organization_members.';
COMMENT ON COLUMN public.profiles.org_role IS 'No longer read or written: see organization_members.';
COMMENT ON TABLE public.organizations IS 'RLS: SELECT for current members through my_memberships(). UPDATE: no client policy, only through functions (ADR-0140). INSERT: only via the auto_create_profile trigger. DELETE: no policy by design. Soft-delete via deleted_at (RLS filters it). A person can belong to several, through organization_members (ADR-0143).';

-- replaces auto_create_profile from 20261222171300_keep_signup_failure_record.sql
CREATE OR REPLACE FUNCTION "public"."auto_create_profile"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_org_id       uuid;
  v_display_name text;
BEGIN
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

  INSERT INTO public.organization_members (organization_id, user_id, org_role)
  VALUES (v_org_id, NEW.id, 'owner');

  RETURN NEW;

EXCEPTION WHEN OTHERS THEN
  RAISE LOG 'auto_create_profile failed: user_id=% sqlstate=%', NEW.id, SQLSTATE;
  RAISE EXCEPTION 'Could not create the profile' USING ERRCODE = SQLSTATE;
END;
$$;

-- replaces deactivate_user from 20261222221600_close_sessions_on_deactivation.sql
CREATE OR REPLACE FUNCTION public.deactivate_user(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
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

  IF p_user_id = (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Cannot deactivate yourself. Use account settings instead.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = false,
      deactivated_at  = now(),
      deactivated_by  = (SELECT auth.uid()),
      updated_by      = (SELECT auth.uid())
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  DELETE FROM auth.one_time_tokens WHERE user_id = p_user_id;
  DELETE FROM auth.sessions WHERE user_id = p_user_id;

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    (SELECT auth.uid()),
    'user.deactivated',
    'user',
    p_user_id::text,
    jsonb_build_object('is_active', true),
    jsonb_build_object('is_active', false)
  );

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$function$;

-- replaces get_admin_users from 20261222175032_return_last_page_past_the_end.sql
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
    LEFT JOIN auth.users au ON au.id = p.id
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

-- replaces get_my_profile from 20260612024824_squashed_baseline.sql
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
  WHERE p.id = (SELECT auth.uid())
    AND p.deleted_at IS NULL;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$$;

-- replaces get_organization_members from 20261223020100_ignore_accents_in_member_search.sql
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
  IF NOT public.is_org_admin(p_org_id) THEN
    RAISE EXCEPTION 'Org admin access required'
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

-- replaces update_my_profile from 20261222174400_only_owner_renames_automatic_organization.sql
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

  PERFORM public.lock_organizations_of(v_uid);
  PERFORM public.require_active_user();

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

  IF p_first_name IS NOT NULL AND NOT p_clear_first_name THEN
    UPDATE public.organizations
    SET name = LEFT(p_first_name, 85) || '''s organization',
        updated_at = now(),
        updated_by = v_uid
    WHERE id IN (
      SELECT organization_id
      FROM public.organization_members
      WHERE user_id = v_uid AND org_role = 'owner' AND deleted_at IS NULL
    )
      AND created_by = v_uid
      AND is_name_custom = false
      AND deleted_at IS NULL;
  END IF;

  RETURN v_result;
END;
$function$;

COMMENT ON FUNCTION public.update_my_profile(text, text, text, text, text, boolean, boolean, boolean, boolean) IS 'Updates the caller''s own profile. A new first name also renames the organization they created, while they own it and nobody has customized the name.';

DROP FUNCTION public.update_my_organization_name(text);

CREATE FUNCTION public.update_organization_name(p_org_id uuid, p_name text)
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
      is_name_custom = true,
      updated_at = now(),
      updated_by = (SELECT auth.uid())
  WHERE id = p_org_id
    AND deleted_at IS NULL
  RETURNING json_build_object('id', id, 'name', name, 'slug', slug) INTO v_result;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Organization not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.update_organization_name(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_organization_name(uuid, text) TO authenticated, service_role;

CREATE FUNCTION public.has_other_active_owner(p_org_id uuid, p_user_id uuid)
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
  )
$function$;

COMMENT ON FUNCTION public.has_other_active_owner(uuid, uuid) IS 'Lock the Organization first, in an earlier statement, or two owners who go at once each count the other.';

REVOKE ALL ON FUNCTION public.has_other_active_owner(uuid, uuid) FROM PUBLIC, anon, authenticated;

DROP TRIGGER keep_organization_owner_on_delete ON public.profiles;
DROP TRIGGER keep_organization_owner_on_deactivate ON public.profiles;

-- replaces keep_organization_owner from 20261222194419_count_deactivated_members_when_an_owner_goes.sql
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
             count(*) FILTER (WHERE p.deactivated_at IS NULL AND m.org_role = 'owner') AS active_owners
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

COMMENT ON FUNCTION public.keep_organization_owner() IS 'Refuses with ORG01 what would leave the active members of any of the person''s Organizations without an active owner. An owner who is deleted, hard or soft, cannot come back, so then deactivated members count too, but a deactivated owner does not: two of them could each need the other to return first. Locks the Organizations first, in id order, like every function that changes a Membership.';

CREATE TRIGGER keep_organization_owner_on_delete
  BEFORE DELETE ON public.profiles
  FOR EACH ROW
  WHEN (OLD.deleted_at IS NULL)
  EXECUTE FUNCTION public.keep_organization_owner();

CREATE TRIGGER keep_organization_owner_on_deactivate
  BEFORE UPDATE OF deactivated_at, deleted_at ON public.profiles
  FOR EACH ROW
  WHEN (
    OLD.deleted_at IS NULL
    AND (NEW.deleted_at IS NOT NULL OR (OLD.deactivated_at IS NULL AND NEW.deactivated_at IS NOT NULL))
  )
  EXECUTE FUNCTION public.keep_organization_owner();

-- replaces update_member_role from 20261222173737_serialize_owner_changes.sql
CREATE OR REPLACE FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id   uuid := (SELECT auth.uid());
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

CREATE FUNCTION public.remove_organization_member(p_org_id uuid, p_user_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id   uuid := (SELECT auth.uid());
  v_leaves      boolean := p_user_id IS NOT DISTINCT FROM (SELECT auth.uid());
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

REVOKE ALL ON FUNCTION public.remove_organization_member(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_organization_member(uuid, uuid) TO authenticated, service_role;

-- replaces reactivate_user from 20260612024824_squashed_baseline.sql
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

  IF p_user_id = (SELECT auth.uid()) THEN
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

  PERFORM set_config('app.bypass_columns', 'is_active,deactivated_at,deactivated_by', true);

  UPDATE public.profiles
  SET is_active       = true,
      deactivated_at  = NULL,
      deactivated_by  = NULL,
      updated_by      = (SELECT auth.uid())
  WHERE id = p_user_id;

  PERFORM set_config('app.bypass_columns', '', true);

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, before_data, after_data
  ) VALUES (
    (SELECT auth.uid()),
    'user.reactivated',
    'user',
    p_user_id::text,
    jsonb_build_object('is_active', false),
    jsonb_build_object('is_active', true)
  );

  RETURN jsonb_build_object('status', 'ok', 'user_id', p_user_id);
END;
$$;

CREATE FUNCTION public.need_active_owner_to_return()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.lock_organizations_of(OLD.id);

  IF EXISTS (
    SELECT 1
    FROM public.organization_members m
    WHERE m.user_id = OLD.id
      AND m.org_role <> 'owner'
      AND m.deleted_at IS NULL
      AND NOT public.has_other_active_owner(m.organization_id, OLD.id)
  ) THEN
    RAISE EXCEPTION 'The organization has no active owner: reactivate its owner first'
      USING ERRCODE = 'ORG01';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.need_active_owner_to_return() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER need_active_owner_to_return
  BEFORE UPDATE OF deactivated_at ON public.profiles
  FOR EACH ROW
  WHEN (OLD.deactivated_at IS NOT NULL AND NEW.deactivated_at IS NULL AND NEW.deleted_at IS NULL)
  EXECUTE FUNCTION public.need_active_owner_to_return();

DROP FUNCTION public.get_my_organization_id();

COMMENT ON FUNCTION public.get_my_profile() IS 'Returns the authenticated user''s own profile with app_role. Security INVOKER: relies on profiles RLS.';

COMMIT;
