-- User Activity Tracking
--
-- Adds last_active tracking (5-min throttled, HOT-update friendly) and surfaces
-- both auth.users.last_sign_in_at (native) and user_activity.last_active_at in
-- the admin users RPC.
--
-- Design:
--   - Separate table (not column on profiles) to isolate write amplification.
--     profiles has heavy GIN/btree indexes for search; an UPDATE on a non-HOT
--     column there would invalidate them.
--   - fillfactor 80 reserves page space so updates are Heap-Only Tuples (HOT):
--     no index rewrite, no row migration.
--   - No index on last_active_at (HOT requires no indexed column to change).
--     Admin RPC reads it via JOIN on PK (user_id), which is enough.
--   - 5-minute throttle pushed into SQL via ON CONFLICT ... WHERE clause:
--     middleware fires touch_user_activity on every authenticated request,
--     but the actual UPDATE is a no-op ~99% of the time.

------------------------------------------------------------------------------
-- 1. user_activity table
------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.user_activity (
  user_id        uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  last_active_at timestamptz NOT NULL DEFAULT now()
) WITH (fillfactor = 80);

COMMENT ON TABLE public.user_activity IS
  'Throttled last-active timestamp per user. Updated at most every 5 minutes from proxy middleware. HOT-update friendly (fillfactor 80, no secondary indexes).';

ALTER TABLE public.user_activity ENABLE ROW LEVEL SECURITY;

-- Admins can read all rows. Regular reads happen via get_admin_users (SECURITY
-- DEFINER bypasses RLS). The policy is here as defense in depth for any direct
-- table access.
CREATE POLICY "user_activity_admin_read"
  ON public.user_activity
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

------------------------------------------------------------------------------
-- 2. touch_user_activity RPC (throttled writer)
------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.touch_user_activity()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_temp', 'pg_catalog', 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.user_activity (user_id, last_active_at)
  VALUES (v_uid, now())
  ON CONFLICT (user_id) DO UPDATE
    SET last_active_at = EXCLUDED.last_active_at
    WHERE public.user_activity.last_active_at < now() - interval '1 minute';
END;
$$;

ALTER FUNCTION public.touch_user_activity() OWNER TO postgres;

COMMENT ON FUNCTION public.touch_user_activity() IS
  'Updates last_active_at for the calling user, throttled to once per minute via ON CONFLICT WHERE clause. Called from proxy.ts middleware (per request) and useActivityHeartbeat hook (every 60s while tab visible) fire-and-forget. SECURITY DEFINER bypasses user_activity RLS.';

REVOKE ALL ON FUNCTION public.touch_user_activity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.touch_user_activity() TO authenticated;

------------------------------------------------------------------------------
-- 3. get_admin_users: add last_sign_in_at + last_active_at to response
------------------------------------------------------------------------------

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

  -- Validate sort params. last_active_at and last_sign_in_at are NOT sortable
  -- (no index; sorting would require an index that breaks HOT updates).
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
      p.deactivated_at,
      au.last_sign_in_at,
      ua.last_active_at,
      COUNT(*) OVER() AS total_count
    FROM public.profiles p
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
  'Paginated, sortable user listing for app admins. Accent-insensitive, UUID-aware search via immutable_unaccent() on GIN-indexed columns. Includes last_sign_in_at (auth.users) and last_active_at (user_activity). Response: {data, total, page, page_size, total_pages}.';
