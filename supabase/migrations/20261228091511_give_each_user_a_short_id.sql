ALTER TABLE public.profiles ADD COLUMN public_id text;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_public_id_format CHECK (
  public_id ~ '^user_[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{16}$'
) NOT VALID;
ALTER TABLE public.profiles VALIDATE CONSTRAINT profiles_public_id_format;
CREATE UNIQUE INDEX profiles_public_id_key ON public.profiles (public_id);

CREATE TRIGGER assign_public_id BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION identity_private.assign_public_id('user');
CREATE TRIGGER guard_public_id BEFORE UPDATE ON public.profiles
  FOR EACH ROW WHEN (NEW.public_id IS DISTINCT FROM OLD.public_id)
  EXECUTE FUNCTION identity_private.guard_public_id();

DROP TRIGGER set_updated_at ON public.profiles;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW WHEN (NEW.public_id IS NOT DISTINCT FROM OLD.public_id)
  EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER set_audit_user ON public.profiles;
CREATE TRIGGER set_audit_user BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_audit_user();
CREATE TRIGGER set_audit_user_on_update BEFORE UPDATE ON public.profiles
  FOR EACH ROW WHEN (NEW.public_id IS NOT DISTINCT FROM OLD.public_id)
  EXECUTE FUNCTION public.set_audit_user();

DROP TRIGGER announce_update ON public.profiles;
CREATE TRIGGER announce_update AFTER UPDATE ON public.profiles
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change
  FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change('public_id');

CREATE FUNCTION identity_private.fill_profile_public_ids(p_batch int DEFAULT 500)
RETURNS int
LANGUAGE plpgsql
SET search_path TO ''
AS $$
DECLARE
  v_filled int;
BEGIN
  UPDATE public.profiles p
  SET public_id = identity_private.issue_public_id('user')
  FROM (
    SELECT id FROM public.profiles WHERE public_id IS NULL LIMIT p_batch FOR UPDATE SKIP LOCKED
  ) batch
  WHERE p.id = batch.id;
  GET DIAGNOSTICS v_filled = ROW_COUNT;
  RETURN v_filled;
END;
$$;

CREATE FUNCTION identity_private.count_missing_public_ids()
RETURNS TABLE(organizations bigint, profiles bigint)
LANGUAGE sql
STABLE
SET search_path TO ''
AS $$
  SELECT
    (SELECT count(*) FROM public.organizations WHERE public_id IS NULL),
    (SELECT count(*) FROM public.profiles WHERE public_id IS NULL);
$$;

CREATE FUNCTION identity_private.is_id_selector(p_text text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $$
  SELECT COALESCE(
    trim(p_text) ~* '^([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|(user|org)_[0-9a-z-]*)$',
    false
  );
$$;

CREATE FUNCTION identity_private.find_profile(p_selector text)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path TO ''
AS $$
  SELECT CASE
    WHEN trim(p_selector) ~ '^(user_)?[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      THEN right(trim(p_selector), 36)::uuid
    ELSE (SELECT id FROM public.profiles WHERE public_id = trim(p_selector))
  END;
$$;

-- replaces set_public_id_output from 20261228090106_let_the_operator_choose_the_public_id_output.sql
CREATE OR REPLACE FUNCTION identity_private.set_public_id_output(p_output text)
RETURNS void
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  IF p_output IS NULL OR p_output NOT IN ('prefixed_uuid', 'uuid', 'compact') THEN
    RAISE EXCEPTION 'The public ID output must be prefixed_uuid, uuid or compact'
      USING ERRCODE = '22023';
  END IF;

  IF p_output = 'compact' AND EXISTS (
    SELECT FROM identity_private.count_missing_public_ids() missing
    WHERE missing.organizations + missing.profiles > 0
  ) THEN
    RAISE EXCEPTION 'Some Users or Organizations have no short ID yet'
      USING ERRCODE = '55000', HINT = 'Run the fill functions until count_missing_public_ids() answers zero.';
  END IF;

  INSERT INTO public.app_settings AS setting (key, value, value_type, description, is_public)
  VALUES (
    'public_id_output', pg_catalog.to_jsonb(p_output), 'string',
    'Format of the User and Organization IDs that the app writes. Only identity_private.set_public_id_output changes it.',
    true
  )
  ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value, value_type = EXCLUDED.value_type, description = EXCLUDED.description,
      is_public = true, deleted_at = NULL, deleted_by = NULL
  WHERE setting.value IS DISTINCT FROM EXCLUDED.value OR NOT setting.is_public OR setting.deleted_at IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION
  identity_private.fill_profile_public_ids(int),
  identity_private.count_missing_public_ids(),
  identity_private.is_id_selector(text),
  identity_private.find_profile(text),
  identity_private.set_public_id_output(text)
FROM PUBLIC, anon, authenticated, service_role;

-- replaces get_admin_users from 20261227035001_resolve_the_app_actor.sql
CREATE OR REPLACE FUNCTION public.get_admin_users(p_page integer DEFAULT 1, p_page_size integer DEFAULT 20, p_search text DEFAULT ''::text, p_role text DEFAULT NULL::text, p_status text DEFAULT NULL::text, p_sort_by text DEFAULT 'created_at'::text, p_sort_dir text DEFAULT 'desc'::text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_safe_search      text;
  v_unaccent_search  text;
  v_is_selector      boolean := identity_private.is_id_selector(p_search);
  v_selected_id      uuid := identity_private.find_profile(p_search);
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

  WITH matching AS (
    SELECT p.id
    FROM public.profiles p
    WHERE p.deleted_at IS NULL
      AND (NOT v_is_selector OR p.id = v_selected_id)
      AND (
        v_is_selector OR v_safe_search = '' OR (
          public.immutable_unaccent(p.first_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.last_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.email) ILIKE '%' || v_unaccent_search || '%'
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
      p.public_id,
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
