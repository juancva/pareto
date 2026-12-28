DROP FUNCTION public.get_admin_audit_logs(text, integer, text, uuid, text, text, timestamptz, timestamptz);

-- replaces get_admin_audit_logs from 20261223060000_search_audit_log_by_who_acted.sql
CREATE FUNCTION public.get_admin_audit_logs(
  p_cursor text DEFAULT NULL,
  p_page_size integer DEFAULT 20,
  p_search text DEFAULT NULL,
  p_user_id uuid DEFAULT NULL,
  p_action text DEFAULT NULL,
  p_entity_type text DEFAULT NULL,
  p_date_from timestamptz DEFAULT NULL,
  p_date_to timestamptz DEFAULT NULL,
  p_user_public_id text DEFAULT NULL
)
RETURNS json
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
DECLARE
  v_cursor_ts      timestamptz;
  v_cursor_id      uuid;
  v_cursor_json    json;
  v_safe_size      int;
  v_safe_search    text;
  v_unaccent_search text;
  v_search_uuid    uuid;
  v_search_actor  uuid;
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

  IF p_user_public_id IS NOT NULL THEN
    IF p_user_id IS NOT NULL THEN
      RAISE EXCEPTION 'Name the user by one ID' USING ERRCODE = '22023';
    END IF;
    SELECT id INTO p_user_id FROM public.profiles WHERE public_id = p_user_public_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'No user has this ID' USING ERRCODE = 'UID01';
    END IF;
  END IF;

  v_safe_search := COALESCE(TRIM(p_search), '');
  IF identity_private.is_id_selector(v_safe_search) THEN
    v_search_actor := identity_private.find_profile(v_safe_search);
    IF v_search_actor IS NULL THEN
      RAISE EXCEPTION 'No user has this ID' USING ERRCODE = 'UID01';
    END IF;
    IF v_safe_search NOT LIKE 'user\_%' THEN
      v_search_uuid := v_search_actor;
      v_search_actor := NULL;
    END IF;
    v_safe_search := '';
  END IF;
  v_safe_search := replace(replace(replace(v_safe_search, '\', '\\'), '%', '\%'), '_', '\_');
  v_unaccent_search := public.immutable_unaccent(v_safe_search);

  IF p_cursor IS NULL THEN

    IF v_safe_search = '' AND COALESCE(v_search_uuid, v_search_actor, p_user_id) IS NULL AND p_action IS NULL
       AND p_entity_type IS NULL AND p_date_from IS NULL AND p_date_to IS NULL THEN
      SELECT reltuples::int INTO v_total_count
      FROM pg_class WHERE relname = 'audit_logs';

      IF v_total_count < 0 THEN
        SELECT count(*)::int INTO v_total_count
        FROM (SELECT 1 FROM public.audit_logs LIMIT 10000) capped;
      END IF;

    ELSIF v_safe_search = '' THEN
      SELECT COUNT(*)::int INTO v_total_count
      FROM public.audit_logs al
      WHERE (v_search_actor IS NULL OR al.user_id = v_search_actor)
        AND (v_search_uuid IS NULL OR v_search_uuid IN (al.id, al.user_id) OR al.entity_id = v_search_uuid::text)
        AND (p_user_id IS NULL OR al.user_id = p_user_id)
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
          public.immutable_unaccent(al.action) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(al.entity_type) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(al.entity_id) ILIKE '%' || v_unaccent_search || '%'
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
          public.immutable_unaccent(p.first_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.last_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.email) ILIKE '%' || v_unaccent_search || '%'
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

  SELECT
    COALESCE(json_agg(row_to_json(r)), '[]'::json),
    COALESCE(count(*)::int, 0)
  INTO v_logs, v_row_count
  FROM (
    SELECT
      al.id,
      al.user_id,
      p.public_id    AS user_public_id,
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
          public.immutable_unaccent(al.action) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(al.entity_type) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(al.entity_id) ILIKE '%' || v_unaccent_search || '%'
          OR al.user_id IN (
            SELECT id FROM public.profiles
            WHERE public.immutable_unaccent(first_name) ILIKE '%' || v_unaccent_search || '%'
               OR public.immutable_unaccent(last_name) ILIKE '%' || v_unaccent_search || '%'
               OR public.immutable_unaccent(email) ILIKE '%' || v_unaccent_search || '%'
          )
        )
      )
      AND (v_search_actor IS NULL OR al.user_id = v_search_actor)
      AND (v_search_uuid IS NULL OR v_search_uuid IN (al.id, al.user_id) OR al.entity_id = v_search_uuid::text)
      AND (p_user_id IS NULL OR al.user_id = p_user_id)
      AND (p_action IS NULL OR al.action = p_action)
      AND (p_entity_type IS NULL OR al.entity_type = p_entity_type)
      AND (p_date_from IS NULL OR al.created_at >= p_date_from)
      AND (p_date_to IS NULL OR al.created_at <= p_date_to)
    ORDER BY al.created_at DESC, al.id DESC
    LIMIT v_safe_size + 1
  ) r;

  v_has_more := v_row_count > v_safe_size;

  IF v_has_more THEN
    SELECT json_agg(row_to_json(t))
    INTO v_logs
    FROM (
      SELECT r.*
      FROM json_to_recordset(v_logs) AS r(
        id uuid,
        user_id uuid,
        user_public_id text,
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

REVOKE EXECUTE ON FUNCTION public.get_admin_audit_logs(text, integer, text, uuid, text, text, timestamptz, timestamptz, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_logs(text, integer, text, uuid, text, text, timestamptz, timestamptz, text) TO authenticated, service_role;
