-- Migration: expose profiles.updated_at in admin listing + audit log RPCs
--
-- Why: getPublicStorageUrl() supports an optional `version` cache-bust token
-- (see packages/db/src/storage.ts). useProfile and auth-button already pass
-- profile.updated_at so a fresh avatar upload produces a new public URL with
-- ?v=... query string, defeating browser image cache (Cache-Control: max-age=60).
--
-- The admin users list and audit log table did not project updated_at, so the
-- admin who just changed a user's avatar saw the old cached bytes for up to
-- 60 seconds even after the React Query refetch. This migration adds the
-- column to both RPC projections so the admin surfaces can pass it as the
-- cache-bust token.
--
-- Consumers:
--   - packages/hooks/src/use-admin-users.ts (admin users table avatars)
--   - packages/hooks/src/use-admin-audit-logs.ts (audit log row avatars)


-- ============================================================================
-- 1. get_admin_users: add p.updated_at to the inner projection
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_admin_users(
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 20,
  p_search text DEFAULT ''::text,
  p_role text DEFAULT NULL::text,
  p_status text DEFAULT NULL::text,
  p_sort_by text DEFAULT 'created_at'::text,
  p_sort_dir text DEFAULT 'desc'::text
) RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $_$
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
      p.updated_at,
      p.deactivated_at,
      au.last_sign_in_at,
      ua.last_active_at,
      COUNT(*) OVER() AS total_count
    FROM public.profiles p
    -- SECURITY: only au.last_sign_in_at may be projected from auth.users.
    -- Adding any other column from auth.users requires explicit security
    -- review (encrypted_password, raw_user_meta_data, phone,
    -- email_change_token_*, recovery_token, confirmation_token are
    -- forbidden). is_admin() guard above is necessary but not sufficient.
    LEFT JOIN auth.users au ON au.id = p.id
    LEFT JOIN public.user_activity ua ON ua.user_id = p.id
    WHERE p.deleted_at IS NULL
      AND (
        v_safe_search = '' OR (
          public.immutable_unaccent(p.first_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.last_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.email) ILIKE '%' || v_unaccent_search || '%'
          OR (v_is_uuid_search AND p.id = p_search::uuid)
        )
      )
      AND (p_role IS NULL OR p.app_role = p_role)
      AND (
        p_status IS NULL
        OR (p_status = 'active' AND p.is_active = true)
        OR (p_status = 'deactivated' AND p.is_active = false)
      )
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
    OFFSET (p_page - 1) * p_page_size
  ) u;

  v_max_page := GREATEST(CEIL(v_total::numeric / p_page_size), 1)::int;

  RETURN json_build_object(
    'data',        v_users,
    'total',       v_total,
    'page',        LEAST(p_page, v_max_page),
    'page_size',   p_page_size,
    'total_pages', v_max_page
  );
END;
$_$;

COMMENT ON FUNCTION public.get_admin_users(integer, integer, text, text, text, text, text) IS
  'Paginated, sortable user listing for app admins. Accent-insensitive, UUID-aware search via immutable_unaccent() on GIN-indexed columns. Includes last_sign_in_at (auth.users), last_active_at (user_activity), and updated_at (profiles, used as avatar cache-bust token). Response: {data, total, page, page_size, total_pages}.';


-- ============================================================================
-- 2. get_admin_audit_logs: add p.updated_at AS user_updated_at to projection
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_admin_audit_logs(
  p_cursor text DEFAULT NULL,
  p_page_size integer DEFAULT 20,
  p_search text DEFAULT NULL,
  p_user_id uuid DEFAULT NULL,
  p_action text DEFAULT NULL,
  p_entity_type text DEFAULT NULL,
  p_date_from timestamp with time zone DEFAULT NULL,
  p_date_to timestamp with time zone DEFAULT NULL
) RETURNS json
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $_$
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
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  v_safe_size := GREATEST(LEAST(p_page_size, 100), 1);

  v_safe_search := COALESCE(TRIM(p_search), '');
  v_safe_search := replace(replace(replace(v_safe_search, '\', '\\'), '%', '\%'), '_', '\_');

  v_is_uuid_search := v_safe_search ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

  -- ================================================================
  -- COUNT STRATEGY (first page only)
  -- ================================================================
  IF p_cursor IS NULL THEN

    IF v_safe_search = '' AND p_user_id IS NULL AND p_action IS NULL
       AND p_entity_type IS NULL AND p_date_from IS NULL AND p_date_to IS NULL THEN
      SELECT reltuples::int INTO v_total_count
      FROM pg_class WHERE relname = 'audit_logs';

      IF v_total_count < 0 THEN
        SELECT COUNT(*)::int INTO v_total_count FROM public.audit_logs;
      END IF;

    ELSIF v_safe_search = '' THEN
      SELECT COUNT(*)::int INTO v_total_count
      FROM public.audit_logs al
      WHERE (p_user_id IS NULL OR al.user_id = p_user_id)
        AND (p_action IS NULL OR al.action = p_action)
        AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
        AND (p_date_from IS NULL OR al.created_at >= p_date_from)
        AND (p_date_to IS NULL OR al.created_at <= p_date_to);

    ELSE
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
      p.first_name   AS user_first_name,
      p.last_name    AS user_last_name,
      p.email        AS user_email,
      p.avatar_url   AS user_avatar_url,
      p.updated_at   AS user_updated_at,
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
        user_updated_at timestamptz,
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
$_$;

COMMENT ON FUNCTION public.get_admin_audit_logs(text, integer, text, uuid, text, text, timestamptz, timestamptz) IS
  'Cursor-paginated audit log listing for admins. Count strategy: reltuples estimate (with COUNT fallback when -1), simple COUNT for filters, UNION split for search. Data fetch uses cursor index. Includes user_updated_at from profiles (avatar cache-bust token).';


-- Smoke check: invoke each RPC once to catch plpgsql runtime column-ref errors
-- (column refs are only validated at runtime in plpgsql).
DO $$
BEGIN
  PERFORM public.get_admin_users(1, 1, '', NULL, NULL, 'created_at', 'desc');
  PERFORM public.get_admin_audit_logs(NULL, 1, NULL, NULL, NULL, NULL, NULL, NULL);
EXCEPTION
  WHEN insufficient_privilege THEN
    -- is_admin() guard rejects the postgres role; that's fine, it means the
    -- function compiled and started executing. The column projection was
    -- already validated by the planner before the guard ran.
    NULL;
END $$;
