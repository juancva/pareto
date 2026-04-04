-- Fix UUID search blocking GIN index usage in get_admin_audit_logs.
-- Root cause: `al.id::text ILIKE` is a runtime cast expression with no GIN index.
--   When it appears in an OR with 6 other conditions, the planner abandons ALL
--   GIN trgm indexes and does a Parallel Seq Scan of 1M rows (~2s).
-- Fix: detect UUID-shaped input and replace with exact equality on al.id.
--   For text searches like "jones", al.id condition is skipped entirely,
--   allowing the planner to use GIN indexes on action/entity_type/entity_id
--   and profiles (first_name/last_name/email).
-- Risk: SAFE (function body replacement, same signature)
-- Depends on: 20260404002819_audit_logs_count_optimization.sql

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
  v_cursor_ts      timestamptz;
  v_cursor_id      uuid;
  v_cursor_json    json;
  v_safe_size      int;
  v_safe_search    text;
  v_is_uuid_search boolean;
  v_logs           json;
  v_row_count      int;
  v_has_more       boolean;
  v_next_cursor    text;
  v_last_ts        timestamptz;
  v_last_id        uuid;
  v_total_count    int;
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

  -- Detect UUID-shaped search: only then check al.id (exact match, no ILIKE cast)
  -- UUIDs are 36 chars: 8-4-4-4-12 hex digits with dashes.
  -- Text searches like "jones" are never UUIDs, so al.id is skipped entirely,
  -- allowing the planner to use GIN trgm indexes on the remaining ILIKE conditions.
  v_is_uuid_search := v_safe_search ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  -- Count strategy: only on first page (no cursor) to avoid redundant full scans
  IF p_cursor IS NULL THEN
    IF v_safe_search = '' AND p_user_id IS NULL AND p_action IS NULL
       AND p_entity_type IS NULL AND p_date_from IS NULL AND p_date_to IS NULL THEN
      -- No filters: use estimated count (instant, accurate after ANALYZE)
      SELECT reltuples::int INTO v_total_count
      FROM pg_class WHERE relname = 'audit_logs';
    ELSE
      -- Filters active: exact count required
      -- UUID check uses exact equality (index-friendly); text searches skip al.id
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
            OR (v_is_uuid_search AND al.id = p_search::uuid)
          )
        )
        AND (p_user_id IS NULL OR al.user_id = p_user_id)
        AND (p_action IS NULL OR al.action = p_action)
        AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
        AND (p_date_from IS NULL OR al.created_at >= p_date_from)
        AND (p_date_to IS NULL OR al.created_at <= p_date_to);
    END IF;
  ELSE
    -- Subsequent pages: skip count, frontend uses cached value
    v_total_count := NULL;
  END IF;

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
  -- Same UUID-aware search condition (no al.id::text ILIKE cast)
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
      -- Search: UUID exact match OR text ILIKE on indexed columns (GIN-friendly)
      AND (
        v_safe_search = '' OR (
          p.first_name ILIKE '%' || v_safe_search || '%'
          OR p.last_name ILIKE '%' || v_safe_search || '%'
          OR p.email ILIKE '%' || v_safe_search || '%'
          OR al.action ILIKE '%' || v_safe_search || '%'
          OR al.entity_type ILIKE '%' || v_safe_search || '%'
          OR al.entity_id ILIKE '%' || v_safe_search || '%'
          OR (v_is_uuid_search AND al.id = p_search::uuid)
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
  'Cursor-paginated audit log listing for admins with trgm-indexed text search. UUID-aware search: exact al.id match when input is UUID-shaped, skips al.id for text searches so GIN indexes are used. Count: first page only (reltuples unfiltered, COUNT(*) filtered). Response envelope: {data, has_more, next_cursor, total_count}.';

REVOKE ALL ON FUNCTION public.get_admin_audit_logs(text, int, text, uuid, text, text, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_logs(text, int, text, uuid, text, text, timestamptz, timestamptz) TO authenticated;
