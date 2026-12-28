DROP FUNCTION public.get_admin_audit_logs(text, integer, text, text, text, text, timestamptz, timestamptz);

-- replaces get_admin_audit_logs from 20261228203300_write_every_public_id_one_way.sql
CREATE FUNCTION public.get_admin_audit_logs(
  p_cursor      text DEFAULT NULL,
  p_page_size   integer DEFAULT 20,
  p_search      text DEFAULT NULL,
  p_action      text DEFAULT NULL,
  p_entity_type text DEFAULT NULL,
  p_date_from   timestamptz DEFAULT NULL,
  p_date_to     timestamptz DEFAULT NULL
)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_page_size   int := GREATEST(LEAST(p_page_size, 100), 1);
  v_search      text := COALESCE(TRIM(p_search), '');
  v_pattern     text := '%' || public.immutable_unaccent(
    replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_')
  ) || '%';
  v_people      uuid[];
  v_cursor_ts   timestamptz;
  v_cursor_id   uuid;
  v_logs        json;
  v_has_more    boolean;
  v_next_cursor text;
  v_total_count int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  IF p_cursor IS NOT NULL THEN
    BEGIN
      SELECT created_at, id INTO v_cursor_ts, v_cursor_id
      FROM json_to_record(convert_from(decode(p_cursor, 'base64'), 'UTF8')::json)
        AS last_seen(created_at timestamptz, id uuid);
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Invalid cursor' USING ERRCODE = '22023';
    END;
  END IF;

  IF v_search <> '' THEN
    v_people := ARRAY(
      SELECT p.id
      FROM public.profiles p
      WHERE public.immutable_unaccent(p.first_name) ILIKE v_pattern
         OR public.immutable_unaccent(p.last_name) ILIKE v_pattern
         OR public.immutable_unaccent(p.email) ILIKE v_pattern
    );
  ELSIF num_nonnulls(p_cursor, p_action, p_entity_type, p_date_from, p_date_to) = 0 THEN
    SELECT NULLIF(reltuples, -1)::int INTO v_total_count
    FROM pg_catalog.pg_class WHERE oid = 'public.audit_logs'::regclass;
  END IF;

  WITH matching AS NOT MATERIALIZED (
    SELECT al.*
    FROM public.audit_logs al
    WHERE (
        v_search = ''
        OR public.immutable_unaccent(al.action) ILIKE v_pattern
        OR public.immutable_unaccent(al.entity_type) ILIKE v_pattern
        OR public.immutable_unaccent(al.entity_id) ILIKE v_pattern
        OR al.user_public_id = v_search
        OR al.user_id = ANY (v_people)
      )
      AND (p_action IS NULL OR al.action = p_action)
      AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
      AND (p_date_from IS NULL OR al.created_at >= p_date_from)
      AND (p_date_to IS NULL OR al.created_at <= p_date_to)
  ),
  with_one_more AS (
    SELECT * FROM matching m
    WHERE p_cursor IS NULL OR (m.created_at, m.id) < (v_cursor_ts, v_cursor_id)
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT v_page_size + 1
  ),
  page AS (
    SELECT
      m.id,
      m.user_id,
      m.user_public_id,
      p.first_name AS user_first_name,
      p.last_name  AS user_last_name,
      p.email      AS user_email,
      p.avatar_url AS user_avatar_url,
      p.updated_at AS user_updated_at,
      m.action,
      m.entity_type,
      m.entity_id,
      m.before_data,
      m.after_data,
      m.ip_address,
      m.created_at
    FROM with_one_more m
    LEFT JOIN public.profiles p ON p.id = m.user_id
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT v_page_size
  )
  SELECT
    (SELECT COALESCE(json_agg(row_to_json(page) ORDER BY created_at DESC, id DESC), '[]'::json) FROM page),
    (SELECT count(*) FROM with_one_more) > v_page_size,
    (
      SELECT encode(convert_to(json_build_object('created_at', created_at, 'id', id)::text, 'UTF8'), 'base64')
      FROM page ORDER BY created_at, id LIMIT 1
    ),
    CASE WHEN p_cursor IS NULL THEN COALESCE(v_total_count, (SELECT count(*) FROM matching)) END
  INTO v_logs, v_has_more, v_next_cursor, v_total_count;

  RETURN json_build_object(
    'data',        v_logs,
    'has_more',    v_has_more,
    'next_cursor', CASE WHEN v_has_more THEN v_next_cursor END,
    'total_count', v_total_count
  );
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.get_admin_audit_logs(text, integer, text, text, text, timestamptz, timestamptz)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_logs(text, integer, text, text, text, timestamptz, timestamptz)
  TO authenticated, service_role;
