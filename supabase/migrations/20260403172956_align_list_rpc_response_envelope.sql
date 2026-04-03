-- ============================================================
-- Align list RPC response envelopes to supabase/response-envelope standard.
-- Changes: resource-name keys (users/members) -> data, pages -> total_pages,
-- add page_size, flatten nested pagination object in audit logs.
-- Risk: SAFE (CREATE OR REPLACE + 1 DROP for signature change)
-- Depends on: 20260330053712 (get_admin_users), 20260328174637 (get_organization_members),
--             20260330054244 (get_admin_audit_logs)
-- ============================================================

-- ============================================================
-- 1. get_admin_users: users -> data, pages -> total_pages, add page_size
-- Signature unchanged (int, int, text, text, text) -> CREATE OR REPLACE
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_admin_users(
  p_page      int  DEFAULT 1,
  p_page_size int  DEFAULT 20,
  p_search    text DEFAULT '',
  p_role      text DEFAULT NULL,
  p_status    text DEFAULT NULL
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

  -- Clamp pagination params
  p_page      := GREATEST(p_page, 1);
  p_page_size := GREATEST(LEAST(p_page_size, 100), 1);

  -- Escape ILIKE wildcards
  v_safe_search := TRIM(COALESCE(p_search, ''));
  v_safe_search := replace(replace(replace(v_safe_search, '\', '\\'), '%', '\%'), '_', '\_');

  -- Single query with COUNT(*) OVER() for total count
  SELECT
    COALESCE(json_agg(row_to_json(u) ORDER BY u.created_at DESC), '[]'::json),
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
      -- Search filter
      AND (
        v_safe_search = '' OR (
          p.first_name ILIKE '%' || v_safe_search || '%'
          OR p.last_name ILIKE '%' || v_safe_search || '%'
          OR p.email ILIKE '%' || v_safe_search || '%'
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
    ORDER BY p.created_at DESC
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

COMMENT ON FUNCTION public.get_admin_users(int, int, text, text, text) IS
  'Paginated user listing for app admins. Response envelope: {data, total, page, page_size, total_pages}.';

REVOKE ALL ON FUNCTION public.get_admin_users(int, int, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_users(int, int, text, text, text) TO authenticated;

-- ============================================================
-- 2. get_organization_members: members -> data, pages -> total_pages,
--    add p_page_size param (was hardcoded v_limit := 20)
-- Signature changes (uuid, int, text) -> (uuid, int, int, text): must DROP old first
-- ============================================================
DROP FUNCTION IF EXISTS public.get_organization_members(uuid, int, text);

CREATE OR REPLACE FUNCTION public.get_organization_members(
  p_org_id    uuid,
  p_page      int  DEFAULT 1,
  p_page_size int  DEFAULT 20,
  p_search    text DEFAULT ''
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_total       bigint;
  v_members     json;
  v_max_page    int;
  v_safe_search text;
BEGIN
  -- Defense-in-depth: caller must belong to the target org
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

  -- Single query with COUNT(*) OVER() for total count
  SELECT
    COALESCE(json_agg(row_to_json(m) ORDER BY m.email), '[]'::json),
    COALESCE(max(m.total_count), 0)
  INTO v_members, v_total
  FROM (
    SELECT
      pr.id,
      pr.email,
      pr.first_name,
      pr.last_name,
      pr.avatar_url,
      pr.is_active,
      pr.created_at,
      pr.org_role,
      COUNT(*) OVER() AS total_count
    FROM public.profiles pr
    WHERE pr.organization_id = p_org_id
      AND pr.deleted_at IS NULL
      AND pr.deactivated_at IS NULL
      AND (
        v_safe_search = '' OR (
          pr.first_name ILIKE '%' || v_safe_search || '%'
          OR pr.last_name ILIKE '%' || v_safe_search || '%'
          OR pr.email ILIKE '%' || v_safe_search || '%'
        )
      )
    ORDER BY pr.email
    LIMIT p_page_size OFFSET (p_page - 1) * p_page_size
  ) m;

  -- Calculate max page (1 when total is 0 for stable empty first page)
  v_max_page := GREATEST(CEIL(v_total::numeric / p_page_size), 1)::int;

  RETURN json_build_object(
    'data',        v_members,
    'total',       v_total,
    'page',        LEAST(p_page, v_max_page),
    'page_size',   p_page_size,
    'total_pages', v_max_page
  );
END;
$$;

COMMENT ON FUNCTION public.get_organization_members(uuid, int, int, text) IS
  'Paginated org member listing. Response envelope: {data, total, page, page_size, total_pages}.';

REVOKE ALL ON FUNCTION public.get_organization_members(uuid, int, int, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_organization_members(uuid, int, int, text) TO authenticated;

-- ============================================================
-- 3. get_admin_audit_logs: flatten pagination object, snake_case keys
-- Signature unchanged -> CREATE OR REPLACE
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_admin_audit_logs(
  p_cursor      text         DEFAULT NULL,
  p_page_size   int          DEFAULT 20,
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
  v_cursor_ts  timestamptz;
  v_cursor_id  uuid;
  v_cursor_json json;
  v_safe_size  int;
  v_logs       json;
  v_row_count  int;
  v_has_more   boolean;
  v_next_cursor text;
  v_last_ts    timestamptz;
  v_last_id    uuid;
BEGIN
  -- Admin guard
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  -- Clamp page size
  v_safe_size := GREATEST(LEAST(p_page_size, 100), 1);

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
    -- Trim the extra row (compute array once, then extract cursor from last kept row)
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

    -- Extract cursor fields from the last row of the trimmed array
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
    'next_cursor', v_next_cursor
  );
END;
$$;

COMMENT ON FUNCTION public.get_admin_audit_logs(text, int, uuid, text, text, timestamptz, timestamptz) IS
  'Cursor-paginated audit log listing for admins. Response envelope: {data, has_more, next_cursor}.';

REVOKE ALL ON FUNCTION public.get_admin_audit_logs(text, int, uuid, text, text, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_logs(text, int, uuid, text, text, timestamptz, timestamptz) TO authenticated;
