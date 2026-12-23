-- replaces get_organization_members from 20261222175032_return_last_page_past_the_end.sql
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
  v_safe_search := public.immutable_unaccent(v_safe_search);

  WITH matching AS (
    SELECT pr.id
    FROM public.profiles pr
    WHERE pr.organization_id = p_org_id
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
      pr.org_role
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
