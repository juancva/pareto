-- Fix: reltuples returns -1 when table has never been ANALYZEd (fresh local dev).
-- Fallback to COUNT(*) when the estimate is unavailable.
-- Risk: SAFE (function body replacement, same signature)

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

  -- Detect UUID-shaped input: when true, use exact al.id equality (index-friendly).
  v_is_uuid_search := v_safe_search ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  -- ================================================================
  -- COUNT STRATEGY (first page only)
  -- ================================================================
  IF p_cursor IS NULL THEN

    IF v_safe_search = '' AND p_user_id IS NULL AND p_action IS NULL
       AND p_entity_type IS NULL AND p_date_from IS NULL AND p_date_to IS NULL THEN
      -- Case 1: No filters — use estimated count (instant, accurate after ANALYZE).
      -- reltuples is -1 when the table has never been ANALYZEd (e.g., fresh seed).
      -- Fall back to COUNT(*) in that case.
      SELECT reltuples::int INTO v_total_count
      FROM pg_class WHERE relname = 'audit_logs';

      IF v_total_count < 0 THEN
        SELECT COUNT(*)::int INTO v_total_count FROM public.audit_logs;
      END IF;

    ELSIF v_safe_search = '' THEN
      -- Case 2: Non-search filters only.
      SELECT COUNT(*)::int INTO v_total_count
      FROM public.audit_logs al
      WHERE (p_user_id IS NULL OR al.user_id = p_user_id)
        AND (p_action IS NULL OR al.action = p_action)
        AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
        AND (p_date_from IS NULL OR al.created_at >= p_date_from)
        AND (p_date_to IS NULL OR al.created_at <= p_date_to);

    ELSE
      -- Case 3: Search active — UNION split to unlock GIN BitmapOr on both tables.
      SELECT COUNT(*)::int INTO v_total_count
      FROM (
        SELECT al.id
        FROM public.audit_logs al
        WHERE (
          al.action ILIKE '%' || v_safe_search || '%'
          OR al.entity_type ILIKE '%' || v_safe_search || '%'
          OR al.entity_id ILIKE '%' || v_safe_search || '%'
          OR (v_is_uuid_search AND al.id = p_search::uuid)
        )
        AND (p_user_id IS NULL OR al.user_id = p_user_id)
        AND (p_action IS NULL OR al.action = p_action)
        AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
        AND (p_date_from IS NULL OR al.created_at >= p_date_from)
        AND (p_date_to IS NULL OR al.created_at <= p_date_to)

        UNION

        SELECT al.id
        FROM public.audit_logs al
        JOIN public.profiles p ON al.user_id = p.id
        WHERE (
          p.first_name ILIKE '%' || v_safe_search || '%'
          OR p.last_name ILIKE '%' || v_safe_search || '%'
          OR p.email ILIKE '%' || v_safe_search || '%'
        )
        AND (p_user_id IS NULL OR al.user_id = p_user_id)
        AND (p_action IS NULL OR al.action = p_action)
        AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
        AND (p_date_from IS NULL OR al.created_at >= p_date_from)
        AND (p_date_to IS NULL OR al.created_at <= p_date_to)
      ) combined;

    END IF;

  ELSE
    -- Case 4: Cursor pages — skip count entirely.
    v_total_count := NULL;
  END IF;

  -- ================================================================
  -- CURSOR DECODE
  -- ================================================================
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

  -- ================================================================
  -- DATA FETCH (page_size + 1 rows for has_more detection)
  -- ================================================================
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
      (v_cursor_ts IS NULL OR (al.created_at, al.id) < (v_cursor_ts, v_cursor_id))
      AND (
        v_safe_search = '' OR (
          al.action ILIKE '%' || v_safe_search || '%'
          OR al.entity_type ILIKE '%' || v_safe_search || '%'
          OR al.entity_id ILIKE '%' || v_safe_search || '%'
          OR (v_is_uuid_search AND al.id = p_search::uuid)
          OR al.user_id IN (
            SELECT id FROM public.profiles
            WHERE first_name ILIKE '%' || v_safe_search || '%'
               OR last_name ILIKE '%' || v_safe_search || '%'
               OR email ILIKE '%' || v_safe_search || '%'
          )
        )
      )
      AND (p_user_id IS NULL OR al.user_id = p_user_id)
      AND (p_action IS NULL OR al.action = p_action)
      AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
      AND (p_date_from IS NULL OR al.created_at >= p_date_from)
      AND (p_date_to IS NULL OR al.created_at <= p_date_to)
    ORDER BY al.created_at DESC, al.id DESC
    LIMIT v_safe_size + 1
  ) r;

  -- ================================================================
  -- has_more DETECTION AND CURSOR BUILD
  -- ================================================================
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
  'Cursor-paginated audit log listing for admins. Count strategy: reltuples estimate (with COUNT fallback when -1), simple COUNT for filters, UNION split for search. Data fetch uses cursor index.';

REVOKE ALL ON FUNCTION public.get_admin_audit_logs(text, int, text, uuid, text, text, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_logs(text, int, text, uuid, text, text, timestamptz, timestamptz) TO authenticated;
