-- GIN-optimized COUNT for get_admin_audit_logs using UNION split strategy.
--
-- Root cause: OR conditions spanning two tables (audit_logs + profiles via JOIN)
--   prevent the planner from using GIN trigram indexes. It falls back to Parallel
--   Seq Scan on 1M rows (~2s).
--
-- Fix strategy — two-phase count with UNION:
--   Phase 1: audit_logs conditions only (action/entity_type/entity_id/id)
--     → Planner uses GIN BitmapOr. Returns matching audit_log IDs.
--   Phase 2: profiles conditions only (first_name/last_name/email)
--     → Profiles GIN BitmapOr finds matching profiles, Hash Join fetches IDs.
--   UNION deduplicates rows that match both phases.
--
-- Benchmarks on 1M audit_logs + 10K profiles:
--   Before (unconditional JOIN COUNT):   ~2085ms
--   After count-once patch (still JOIN):  ~1098ms (seq scan, still same issue)
--   UNION approach:                        ~210ms (GIN active on both tables)
--   Data fetch with cursor index:           ~17ms  (cursor index + LIMIT 21)
--
-- Data fetch uses subquery approach (not UNION): the cursor index
--   idx_audit_logs_created_at_id drives the scan, stopping at LIMIT 21.
--   Only ~289 rows scanned on average for 9% selectivity search.
--
-- Risk: SAFE (function body replacement, same signature)
-- Depends on: 20260404004621_audit_logs_uuid_search_fix.sql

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
  -- Text searches like "jones" are never UUID-shaped, so al.id is skipped entirely,
  -- allowing GIN trgm indexes to handle all remaining ILIKE conditions.
  v_is_uuid_search := v_safe_search ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  -- ================================================================
  -- COUNT STRATEGY (first page only)
  -- Three cases:
  --   1. No filters at all         → instant estimate via pg_class.reltuples
  --   2. Filters, no search        → simple COUNT (non-GIN indexes, fast)
  --   3. Search active             → UNION split (GIN on each part, ~10x faster)
  --   4. Cursor pages              → skip entirely (frontend caches from page 1)
  -- ================================================================
  IF p_cursor IS NULL THEN

    IF v_safe_search = '' AND p_user_id IS NULL AND p_action IS NULL
       AND p_entity_type IS NULL AND p_date_from IS NULL AND p_date_to IS NULL THEN
      -- Case 1: No filters — use estimated count (instant, accurate after ANALYZE).
      -- Avoid COUNT(*) on 1M rows when the UI just needs an approximate total.
      SELECT reltuples::int INTO v_total_count
      FROM pg_class WHERE relname = 'audit_logs';

    ELSIF v_safe_search = '' THEN
      -- Case 2: Non-search filters only (date range, user_id, action, entity_type).
      -- No ILIKE conditions → no need for GIN. Simple COUNT with btree indexes.
      SELECT COUNT(*)::int INTO v_total_count
      FROM public.audit_logs al
      WHERE (p_user_id IS NULL OR al.user_id = p_user_id)
        AND (p_action IS NULL OR al.action = p_action)
        AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
        AND (p_date_from IS NULL OR al.created_at >= p_date_from)
        AND (p_date_to IS NULL OR al.created_at <= p_date_to);

    ELSE
      -- Case 3: Search active — UNION split to unlock GIN BitmapOr on both tables.
      --
      -- Why UNION (not single OR query):
      --   A single OR spanning two joined tables forces a Hash Left Join followed
      --   by a filter on all 1M rows. The planner cannot use GIN on any branch
      --   because one branch (user_id IN subquery) requires a hash lookup.
      --   Splitting into UNION lets each part independently use its GIN indexes.
      --
      -- Part 1: audit_logs-only conditions.
      --   GIN indexes on action, entity_type, entity_id yield BitmapOr.
      --   UUID check uses exact equality on the pkey (sub-millisecond).
      --
      -- Part 2: profiles conditions.
      --   GIN indexes on first_name, last_name, email yield BitmapOr on profiles
      --   (10K rows). Hash Join fetches the matching audit_log IDs via user_id index.
      --
      -- UNION deduplicates audit_log IDs that match conditions in both parts.
      SELECT COUNT(*)::int INTO v_total_count
      FROM (
        -- Part 1: indexed conditions on audit_logs (action/entity_type/entity_id/id)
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

        -- Part 2: indexed conditions on profiles (first_name/last_name/email)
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
    -- Case 4: Cursor pages — skip count entirely. Frontend caches totalCount from page 1.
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
  --
  -- Uses subquery approach for user search (not UNION) because:
  --   The cursor index idx_audit_logs_created_at_id drives ORDER BY.
  --   PostgreSQL scans rows in date order and stops at LIMIT 21.
  --   Only ~(page_size / selectivity) rows scanned on average.
  --   For 9% selectivity (93K/1M matches): ~225 rows scanned → 17ms.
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
      -- Cursor condition (uses idx_audit_logs_created_at_id)
      (v_cursor_ts IS NULL OR (al.created_at, al.id) < (v_cursor_ts, v_cursor_id))
      -- Search: audit_logs conditions use GIN via OR; user search via exact-id subquery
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
      -- Scalar filters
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
  'Cursor-paginated audit log listing for admins. Search uses UNION split to activate GIN trgm indexes on audit_logs (action/entity_type/entity_id) and profiles (name/email) independently (~210ms on 1M rows). Count: first page only, 3 cases: reltuples (no filters), simple COUNT (filters only), UNION COUNT (search active). Data fetch uses cursor index (17ms). Response: {data, has_more, next_cursor, total_count}.';

REVOKE ALL ON FUNCTION public.get_admin_audit_logs(text, int, text, uuid, text, text, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_logs(text, int, text, uuid, text, text, timestamptz, timestamptz) TO authenticated;
