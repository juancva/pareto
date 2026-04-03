-- ============================================================
-- Add UUID/ID search to get_admin_users and get_admin_audit_logs.
-- Users: adds p.id::text ILIKE to the search fan-out.
-- Audit logs: adds al.id::text ILIKE (was in intermediate migration,
--   dropped in 20260403231645).
-- Risk: SAFE (replace functions with same signatures)
-- Depends on: 20260403231645_audit_logs_total_count.sql
-- ============================================================

-- ============================================================
-- 1. get_admin_users — add id search
-- ============================================================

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
  v_safe_search text;
  v_total       bigint;
  v_users       json;
  v_max_page    int;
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
  IF p_sort_by NOT IN ('created_at', 'first_name', 'last_name', 'email', 'app_role') THEN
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

  -- Single query with COUNT(*) OVER() for total count
  -- Sort uses separate CASE per type group (timestamps vs text)
  -- to satisfy Postgres type homogeneity requirement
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
      -- Search filter (includes UUID search)
      AND (
        v_safe_search = '' OR (
          p.first_name ILIKE '%' || v_safe_search || '%'
          OR p.last_name ILIKE '%' || v_safe_search || '%'
          OR p.email ILIKE '%' || v_safe_search || '%'
          OR p.id::text ILIKE '%' || v_safe_search || '%'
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
      -- Tiebreaker: always secondary sort by id for stable ordering
      p.id
    LIMIT p_page_size
    OFFSET (p_page - 1) * p_page_size
  ) u;

  -- Calculate max page (1 when total is 0 for stable empty first page)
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
  'Paginated, sortable user listing for app admins. Searches name, email, and UUID. Response envelope: {data, total, page, page_size, total_pages}.';

REVOKE ALL ON FUNCTION public.get_admin_users(int, int, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_users(int, int, text, text, text, text, text) TO authenticated;

-- ============================================================
-- 2. get_admin_audit_logs — add al.id search
-- ============================================================

DROP FUNCTION IF EXISTS public.get_admin_audit_logs(text, int, text, uuid, text, text, timestamptz, timestamptz);

CREATE OR REPLACE FUNCTION public.get_admin_audit_logs(
  p_cursor      text         DEFAULT NULL,
  p_page_size   int          DEFAULT 20,
  p_search      text         DEFAULT NULL,
  p_user_id     uuid         DEFAULT NULL,
  p_action      text         DEFAULT NULL,
  p_entity_type text         DEFAULT NULL,
  p_date_from   timestamptz  DEFAULT NULL,
  p_date_to     timestamptz  DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_cursor_ts    timestamptz;
  v_cursor_id    uuid;
  v_cursor_json  json;
  v_safe_size    int;
  v_safe_search  text;
  v_logs         json;
  v_row_count    int;
  v_has_more     boolean;
  v_next_cursor  text;
  v_last_ts      timestamptz;
  v_last_id      uuid;
  v_total_count  int;
BEGIN
  -- Admin guard
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  -- Clamp page size
  v_safe_size := GREATEST(LEAST(p_page_size, 100), 1);

  -- Sanitize search input
  v_safe_search := COALESCE(TRIM(p_search), '');
  v_safe_search := replace(replace(replace(v_safe_search, '\', '\\'), '%', '\%'), '_', '\_');

  -- Total count (same filters, no cursor/limit)
  SELECT COUNT(*)::int INTO v_total_count
  FROM public.audit_logs al
  LEFT JOIN public.profiles p ON al.user_id = p.id
  WHERE
    (
      v_safe_search = '' OR (
        p.first_name ILIKE '%' || v_safe_search || '%'
        OR p.last_name ILIKE '%' || v_safe_search || '%'
        OR p.email ILIKE '%' || v_safe_search || '%'
        OR al.action ILIKE '%' || v_safe_search || '%'
        OR al.entity_type ILIKE '%' || v_safe_search || '%'
        OR al.entity_id ILIKE '%' || v_safe_search || '%'
        OR al.id::text ILIKE '%' || v_safe_search || '%'
      )
    )
    AND (p_user_id IS NULL OR al.user_id = p_user_id)
    AND (p_action IS NULL OR al.action = p_action)
    AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
    AND (p_date_from IS NULL OR al.created_at >= p_date_from)
    AND (p_date_to IS NULL OR al.created_at <= p_date_to);

  -- Decode cursor if provided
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

  -- Fetch page_size + 1 rows for has_more detection
  SELECT
    COALESCE(json_agg(row_to_json(r)), '[]'::json),
    COALESCE(count(*)::int, 0)
  INTO v_logs, v_row_count
  FROM (
    SELECT
      al.id,
      al.user_id,
      p.first_name  AS user_first_name,
      p.last_name   AS user_last_name,
      p.email        AS user_email,
      p.avatar_url   AS user_avatar_url,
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
      -- Cursor condition
      (v_cursor_ts IS NULL OR (al.created_at, al.id) < (v_cursor_ts, v_cursor_id))
      -- Search (includes audit log ID)
      AND (
        v_safe_search = '' OR (
          p.first_name ILIKE '%' || v_safe_search || '%'
          OR p.last_name ILIKE '%' || v_safe_search || '%'
          OR p.email ILIKE '%' || v_safe_search || '%'
          OR al.action ILIKE '%' || v_safe_search || '%'
          OR al.entity_type ILIKE '%' || v_safe_search || '%'
          OR al.entity_id ILIKE '%' || v_safe_search || '%'
          OR al.id::text ILIKE '%' || v_safe_search || '%'
        )
      )
      -- Filters
      AND (p_user_id IS NULL OR al.user_id = p_user_id)
      AND (p_action IS NULL OR al.action = p_action)
      AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
      AND (p_date_from IS NULL OR al.created_at >= p_date_from)
      AND (p_date_to IS NULL OR al.created_at <= p_date_to)
    ORDER BY al.created_at DESC, al.id DESC
    LIMIT v_safe_size + 1
  ) r;

  -- Determine has_more and build next cursor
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
$$;

COMMENT ON FUNCTION public.get_admin_audit_logs(text, int, text, uuid, text, text, timestamptz, timestamptz) IS
  'Cursor-paginated audit log listing for admins with trgm-indexed text search. Searches user name/email, action, entity type/ID, and audit log ID. Response envelope: {data, has_more, next_cursor, total_count}.';

REVOKE ALL ON FUNCTION public.get_admin_audit_logs(text, int, text, uuid, text, text, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_logs(text, int, text, uuid, text, text, timestamptz, timestamptz) TO authenticated;
