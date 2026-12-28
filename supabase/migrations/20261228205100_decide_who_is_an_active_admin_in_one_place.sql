CREATE FUNCTION public.is_active_admin(p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_user_id AND app_role = 'admin' AND is_active AND deleted_at IS NULL
  )
$function$;
REVOKE EXECUTE ON FUNCTION public.is_active_admin(uuid) FROM PUBLIC, anon, authenticated;

-- replaces is_admin from 20261227035001_resolve_the_app_actor.sql
CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT public.is_active_admin(public.get_my_actor_id())
$function$;

-- replaces is_active_user from 20261227035001_resolve_the_app_actor.sql
CREATE OR REPLACE FUNCTION public.is_active_user()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT public.get_my_actor_id()) AND is_active AND deleted_at IS NULL
  )
$function$;

ALTER POLICY user_activity_admin_read ON public.user_activity USING ((SELECT public.is_admin()));

-- replaces get_all_legal_pages from 20261227035001_resolve_the_app_actor.sql
CREATE OR REPLACE FUNCTION public.get_all_legal_pages()
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_result json;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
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

-- replaces upsert_legal_page from 20261227035001_resolve_the_app_actor.sql
CREATE OR REPLACE FUNCTION public.upsert_legal_page(p_slug text, p_title text, p_content_html text, p_is_published boolean, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_actor_id uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_result             json;
  v_current_updated_at timestamptz;
BEGIN
  PERFORM public.assert_internal_role();
  IF NOT public.is_active_admin(p_actor_id) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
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
          CASE WHEN p_is_published THEN now() ELSE NULL END, p_actor_id, p_actor_id)
  ON CONFLICT (slug) DO UPDATE SET
    title        = EXCLUDED.title,
    content_html = EXCLUDED.content_html,
    is_published = EXCLUDED.is_published,
    published_at = CASE
                     WHEN EXCLUDED.is_published AND NOT legal_pages.is_published THEN now()
                     WHEN NOT EXCLUDED.is_published THEN NULL
                     ELSE legal_pages.published_at
                   END,
    updated_by   = p_actor_id,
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

-- replaces create_user_file from 20261228203200_keep_one_private_bucket.sql
CREATE OR REPLACE FUNCTION public.create_user_file(p_user_id uuid, p_storage_path text, p_file_name text, p_file_size bigint, p_mime_type text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_file_id uuid;
BEGIN
  PERFORM public.assert_internal_role();

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_user_id
      AND is_active
      AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Account is deactivated' USING ERRCODE = '28000';
  END IF;

  INSERT INTO public.user_files (
    user_id, storage_path, file_name, file_size, mime_type,
    created_by, updated_by
  ) VALUES (
    p_user_id, p_storage_path, p_file_name, p_file_size, p_mime_type,
    p_user_id, p_user_id
  )
  RETURNING id INTO v_file_id;

  RETURN json_build_object('file_id', v_file_id);
END;
$function$;

-- replaces has_other_active_owner from 20261227035001_resolve_the_app_actor.sql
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
      AND p.deleted_at IS NULL
      AND identity_private.usable_supabase_subject(p.id) IS NOT NULL
  )
$function$;

-- replaces get_organization_members from 20261224000753_open_an_organization_on_the_first_visit.sql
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
      AND pr.is_active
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

-- replaces keep_organization_owner from 20261227035001_resolve_the_app_actor.sql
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
             count(*) FILTER (WHERE p.is_active) AS active_members,
             count(*) FILTER (WHERE p.is_active AND m.org_role = 'owner'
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
        (OLD.is_active AND others.active_members > 0)
        OR (v_goes_for_good AND others.members > 0)
      )
  ) THEN
    RAISE EXCEPTION 'The organization still has members and this is its only owner'
      USING ERRCODE = 'ORG01';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;
