-- Fix UUID search in get_admin_users: replace p.id::text ILIKE with UUID detection.
-- Same anti-pattern as audit_logs: runtime cast blocks GIN trgm indexes on
-- first_name/last_name/email even though those columns have GIN indexes.
-- Impact is low on 10K profiles but prevents index usage as table grows.
-- Risk: SAFE (function body replacement, same signature)

DROP FUNCTION IF EXISTS public.get_admin_users(int, int, text, text, text, text, text);

CREATE OR REPLACE FUNCTION public.get_admin_users(
  p_page      int  DEFAULT 1,
  p_page_size int  DEFAULT 20,
  p_search    text DEFAULT '',
  p_role      text DEFAULT NULL,
  p_status    text DEFAULT NULL,
  p_sort_by   text DEFAULT 'created_at',
  p_sort_dir  text DEFAULT 'desc'
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_safe_search    text;
  v_is_uuid_search boolean;
  v_total          bigint;
  v_users          json;
  v_max_page       int;
BEGIN
  -- Admin guard
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  -- Validate filter values
  IF p_role IS NOT NULL AND p_role NOT IN ('admin', 'standard') THEN
    RAISE EXCEPTION 'Invalid role filter: %. Allowed: admin, standard', p_role
      USING ERRCODE = '22023';
  END IF;

  IF p_status IS NOT NULL AND p_status NOT IN ('active', 'deactivated') THEN
    RAISE EXCEPTION 'Invalid status filter: %. Allowed: active, deactivated', p_status
      USING ERRCODE = '22023';
  END IF;

  -- Validate sort params (allowlist via CASE/WHEN, invalid falls to default)
  IF p_sort_by NOT IN ('created_at', 'first_name', 'last_name', 'email', 'app_role', 'is_active') THEN
    p_sort_by := 'created_at';
  END IF;

  IF p_sort_dir NOT IN ('asc', 'desc') THEN
    p_sort_dir := 'desc';
  END IF;

  -- Clamp pagination params
  p_page      := GREATEST(p_page, 1);
  p_page_size := GREATEST(LEAST(p_page_size, 100), 1);

  -- Escape ILIKE wildcards
  v_safe_search := TRIM(COALESCE(p_search, ''));
  v_safe_search := replace(replace(replace(v_safe_search, '\', '\\'), '%', '\%'), '_', '\_');

  -- UUID detection: exact equality instead of id::text ILIKE (preserves GIN on other columns)
  v_is_uuid_search := v_safe_search ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  -- Single query with COUNT(*) OVER() for total count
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
      p.deactivated_at,
      COUNT(*) OVER() AS total_count
    FROM public.profiles p
    WHERE p.deleted_at IS NULL
      -- Search filter: UUID exact match OR text ILIKE on GIN-indexed columns
      AND (
        v_safe_search = '' OR (
          p.first_name ILIKE '%' || v_safe_search || '%'
          OR p.last_name ILIKE '%' || v_safe_search || '%'
          OR p.email ILIKE '%' || v_safe_search || '%'
          OR (v_is_uuid_search AND p.id = p_search::uuid)
        )
      )
      -- Role filter
      AND (p_role IS NULL OR p.app_role = p_role)
      -- Status filter
      AND (
        p_status IS NULL
        OR (p_status = 'active' AND p.is_active = true)
        OR (p_status = 'deactivated' AND p.is_active = false)
      )
    ORDER BY
      -- Timestamp columns (asc)
      CASE WHEN p_sort_dir = 'asc' THEN
        CASE p_sort_by WHEN 'created_at' THEN p.created_at END
      END ASC NULLS LAST,
      -- Text columns (asc)
      CASE WHEN p_sort_dir = 'asc' THEN
        CASE p_sort_by
          WHEN 'first_name' THEN p.first_name
          WHEN 'last_name'  THEN p.last_name
          WHEN 'email'      THEN p.email
          WHEN 'app_role'   THEN p.app_role
        END
      END ASC NULLS LAST,
      -- Boolean columns (asc)
      CASE WHEN p_sort_dir = 'asc' THEN
        CASE p_sort_by WHEN 'is_active' THEN p.is_active END
      END ASC NULLS LAST,
      -- Timestamp columns (desc)
      CASE WHEN p_sort_dir = 'desc' THEN
        CASE p_sort_by WHEN 'created_at' THEN p.created_at END
      END DESC NULLS LAST,
      -- Text columns (desc)
      CASE WHEN p_sort_dir = 'desc' THEN
        CASE p_sort_by
          WHEN 'first_name' THEN p.first_name
          WHEN 'last_name'  THEN p.last_name
          WHEN 'email'      THEN p.email
          WHEN 'app_role'   THEN p.app_role
        END
      END DESC NULLS LAST,
      -- Boolean columns (desc)
      CASE WHEN p_sort_dir = 'desc' THEN
        CASE p_sort_by WHEN 'is_active' THEN p.is_active END
      END DESC NULLS LAST,
      -- Tiebreaker
      p.id
    LIMIT p_page_size
    OFFSET (p_page - 1) * p_page_size
  ) u;

  -- Calculate max page
  v_max_page := GREATEST(CEIL(v_total::numeric / p_page_size), 1)::int;

  RETURN json_build_object(
    'data',        v_users,
    'total',       v_total,
    'page',        LEAST(p_page, v_max_page),
    'page_size',   p_page_size,
    'total_pages', v_max_page
  );
END;
$$;

COMMENT ON FUNCTION public.get_admin_users(int, int, text, text, text, text, text) IS
  'Paginated, sortable user listing for app admins. UUID-aware search: exact p.id match when input is UUID-shaped, text ILIKE on GIN-indexed columns otherwise. Response envelope: {data, total, page, page_size, total_pages}.';

REVOKE ALL ON FUNCTION public.get_admin_users(int, int, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_users(int, int, text, text, text, text, text) TO authenticated;
