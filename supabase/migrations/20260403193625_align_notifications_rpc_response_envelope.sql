-- ============================================================
-- Align get_my_notifications to response envelope standard.
-- Changes from RETURNS TABLE (total_count per row) to RETURNS json
-- with flat {data, total, page, page_size, total_pages}.
-- Risk: SAFE (DROP + CREATE, return type changes require DROP)
-- Depends on: 20260329034049_notifications.sql
-- Consumer: lib/hooks/use-notifications.ts
-- ============================================================

-- Must DROP because return type changes (TABLE -> json)
DROP FUNCTION IF EXISTS public.get_my_notifications(int, int);

CREATE OR REPLACE FUNCTION public.get_my_notifications(
  p_page      int DEFAULT 1,
  p_page_size int DEFAULT 20
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_temp, pg_catalog, public
AS $$
DECLARE
  v_total       bigint;
  v_notifications json;
  v_max_page    int;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Not authenticated'
      USING ERRCODE = '28000';
  END IF;

  -- Clamp pagination params
  p_page      := GREATEST(p_page, 1);
  p_page_size := GREATEST(LEAST(p_page_size, 100), 1);

  -- Single query with COUNT(*) OVER() for total count
  SELECT
    COALESCE(json_agg(row_to_json(r) ORDER BY r.created_at DESC), '[]'::json),
    COALESCE(max(r.total_count), 0)
  INTO v_notifications, v_total
  FROM (
    SELECT
      n.id,
      n.title,
      n.body,
      n.type,
      n.is_read,
      n.read_at,
      n.metadata,
      n.created_at,
      COUNT(*) OVER() AS total_count
    FROM public.notifications n
    WHERE n.user_id = (SELECT auth.uid())
    ORDER BY n.created_at DESC
    LIMIT p_page_size
    OFFSET (p_page - 1) * p_page_size
  ) r;

  -- Calculate max page (1 when total is 0 for stable empty first page)
  v_max_page := GREATEST(CEIL(v_total::numeric / p_page_size), 1)::int;

  RETURN json_build_object(
    'data',        v_notifications,
    'total',       v_total,
    'page',        LEAST(p_page, v_max_page),
    'page_size',   p_page_size,
    'total_pages', v_max_page
  );
END;
$$;

COMMENT ON FUNCTION public.get_my_notifications(int, int) IS
  'Paginated notifications for current user. Response envelope: {data, total, page, page_size, total_pages}.';

GRANT EXECUTE ON FUNCTION public.get_my_notifications(int, int) TO authenticated;
