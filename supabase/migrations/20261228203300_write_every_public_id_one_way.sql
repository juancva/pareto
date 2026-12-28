CREATE FUNCTION public.new_public_id(p_type text)
RETURNS text
LANGUAGE sql
VOLATILE
SET search_path = ''
AS $$
  SELECT p_type || '_' || string_agg(
    substr(
      '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz',
      (('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 58)::int + 1,
      1
    ),
    ''
  )
  FROM generate_series(1, 16);
$$;

REVOKE ALL ON FUNCTION public.new_public_id(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.new_public_id(text) TO service_role;
COMMENT ON FUNCTION public.new_public_id(text) IS
  'The default of public_id. Sixteen characters carry more than 90 random bits, so, as with a UUID, the same ID is never given twice, not even after its owner is erased. The unique constraint is the last guard.';

-- replaces enforce_public_id from 20261228090835_give_each_organization_a_short_id.sql
CREATE OR REPLACE FUNCTION identity_private.enforce_public_id()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  RAISE EXCEPTION 'A public ID never changes' USING ERRCODE = '42501';
END;
$function$;

DROP TRIGGER set_public_id ON public.profiles;
DROP TRIGGER enforce_public_id ON public.profiles;
DROP TRIGGER set_updated_at ON public.profiles;
DROP TRIGGER announce_update ON public.profiles;
ALTER TABLE public.profiles
  ALTER COLUMN public_id SET DEFAULT public.new_public_id('user'),
  ALTER COLUMN public_id SET NOT NULL;
CREATE TRIGGER enforce_public_id BEFORE UPDATE ON public.profiles
  FOR EACH ROW WHEN (NEW.public_id IS DISTINCT FROM OLD.public_id)
  EXECUTE FUNCTION identity_private.enforce_public_id();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER announce_update AFTER UPDATE ON public.profiles
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change
  FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();

DROP TRIGGER set_public_id ON public.organizations;
DROP TRIGGER enforce_public_id ON public.organizations;
DROP TRIGGER set_updated_at ON public.organizations;
DROP TRIGGER announce_update ON public.organizations;
ALTER TABLE public.organizations
  ALTER COLUMN public_id SET DEFAULT public.new_public_id('org'),
  ALTER COLUMN public_id SET NOT NULL;
CREATE TRIGGER enforce_public_id BEFORE UPDATE ON public.organizations
  FOR EACH ROW WHEN (NEW.public_id IS DISTINCT FROM OLD.public_id)
  EXECUTE FUNCTION identity_private.enforce_public_id();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER announce_update AFTER UPDATE ON public.organizations
  REFERENCING OLD TABLE AS before_change NEW TABLE AS after_change
  FOR EACH STATEMENT EXECUTE FUNCTION public.announce_change();

-- replaces announce_change from 20261228090835_give_each_organization_a_short_id.sql
CREATE OR REPLACE FUNCTION public.announce_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  c_event   constant text := 'table_changed';
  v_id      text := gen_random_uuid();
  v_topics  text[];
  v_unsent  int;
  v_problem text;
BEGIN
  BEGIN
    EXECUTE format(
      'SELECT array_agg(DISTINCT CASE WHEN hears.is_public THEN ''public'' ELSE ''user:'' || hears.person_id || '':profile'' END)
       FROM (SELECT array_agg(ROW(rows.*)::public.%1$I) AS list FROM (%2$s) rows) changed
       CROSS JOIN LATERAL public.%3$I(changed.list) hears
       WHERE changed.list IS NOT NULL AND (hears.is_public OR hears.person_id IS NOT NULL)',
      TG_TABLE_NAME,
      CASE TG_OP
        WHEN 'INSERT' THEN 'SELECT * FROM after_change'
        WHEN 'DELETE' THEN 'SELECT * FROM before_change'
        ELSE 'SELECT * FROM before_change UNION ALL SELECT * FROM after_change'
      END,
      'who_hears_about_' || TG_TABLE_NAME
    ) INTO v_topics;

    PERFORM realtime.send(jsonb_build_object('table', TG_TABLE_NAME, 'id', v_id), c_event, topic, true)
    FROM unnest(v_topics) topic;

    SELECT count(*) INTO v_unsent
    FROM unnest(v_topics) expected
    WHERE NOT EXISTS (
      SELECT FROM realtime.messages m
      WHERE m.topic = expected AND m.extension = 'broadcast' AND m.private
        AND m.inserted_at >= timezone('utc', now()) AND m.payload->>'id' = v_id
    );
    IF v_unsent > 0 THEN
      v_problem := format('realtime.send dropped %s of %s notices', v_unsent, cardinality(v_topics));
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_problem := SQLSTATE || ' ' || SQLERRM;
  END;

  IF v_problem IS NOT NULL THEN
    BEGIN
      INSERT INTO public.system_logs (level, source, message, context)
      VALUES (
        'error', 'trigger.announce_change', 'A change was saved without telling everyone who sees it',
        jsonb_build_object('table', TG_TABLE_NAME, 'operation', TG_OP, 'error', v_problem)
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'announce_change could not log a failure on %: %', TG_TABLE_NAME, SQLSTATE;
    END;
  END IF;

  RETURN NULL;
END;
$function$;

COMMENT ON FUNCTION public.announce_change() IS
  'The only sender of change notices. Asks who_hears_about_<table>() over the rows before and after a statement and sends each person, or the topic public, one notice with the table name. It has no list of columns, so a new one is announced too. A failure is written to system_logs and never cancels the save; it writes there directly because log_event() refuses a signed-in user, also from a trigger. realtime.send() hides its own errors, so the messages are counted: by the id of this announcement, and from the start of the transaction because a version of Realtime may stamp them with it. extension and private make the count use the index of realtime.messages. Topic ACL: "Profile topic owner only" and "Public topic everyone".';

-- replaces upsert_app_setting from 20261228090106_let_the_operator_choose_the_public_id_output.sql
CREATE OR REPLACE FUNCTION public.upsert_app_setting(p_key text, p_value jsonb, p_description text DEFAULT NULL::text, p_value_type text DEFAULT 'string'::text, p_is_public boolean DEFAULT false, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS app_settings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_result public.app_settings;
  v_json_type text;
  v_current_updated_at timestamptz;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required'
      USING ERRCODE = '42501';
  END IF;

  IF p_key !~ '^[a-z][a-z0-9_]{1,63}$' THEN
    RAISE EXCEPTION 'Invalid setting key: must be 2-64 lowercase alphanumeric chars starting with a letter'
      USING ERRCODE = '22023';
  END IF;

  v_json_type := jsonb_typeof(p_value);
  CASE p_value_type
    WHEN 'string' THEN
      IF v_json_type != 'string' THEN
        RAISE EXCEPTION 'value must be a JSON string for value_type=string'
          USING ERRCODE = '22023';
      END IF;
    WHEN 'integer' THEN
      IF v_json_type != 'number' THEN
        RAISE EXCEPTION 'value must be a JSON number for value_type=integer'
          USING ERRCODE = '22023';
      END IF;
    WHEN 'boolean' THEN
      IF v_json_type != 'boolean' THEN
        RAISE EXCEPTION 'value must be a JSON boolean for value_type=boolean'
          USING ERRCODE = '22023';
      END IF;
    WHEN 'json' THEN
      NULL;
    ELSE
      RAISE EXCEPTION 'Invalid value_type: must be string, integer, boolean, or json'
        USING ERRCODE = '22023';
  END CASE;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('app_settings:' || p_key, 0));

  SELECT updated_at INTO v_current_updated_at
  FROM public.app_settings
  WHERE key = p_key AND deleted_at IS NULL
  FOR UPDATE;

  IF v_current_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_updated_at', v_current_updated_at)::text;
  END IF;

  INSERT INTO public.app_settings (key, value, description, value_type, is_public, created_by, updated_by)
  VALUES (p_key, p_value, p_description, p_value_type, p_is_public, (SELECT public.get_my_actor_id()), (SELECT public.get_my_actor_id()))
  ON CONFLICT (key)
  DO UPDATE SET
    value       = EXCLUDED.value,
    description = COALESCE(EXCLUDED.description, app_settings.description),
    value_type  = EXCLUDED.value_type,
    is_public   = EXCLUDED.is_public,
    updated_at  = now(),
    updated_by  = (SELECT public.get_my_actor_id()),
    deleted_at  = NULL,
    deleted_by  = NULL
  RETURNING * INTO v_result;

  INSERT INTO public.audit_logs (
    user_id, action, entity_type, entity_id, after_data
  ) VALUES (
    (SELECT public.get_my_actor_id()),
    'setting.updated',
    'setting',
    v_result.key,
    jsonb_build_object('value', v_result.value, 'isPublic', v_result.is_public)
  );

  RETURN v_result;
END;
$function$;

DELETE FROM public.app_settings WHERE key IN ('public_id_output', 'public_id_generation');

ALTER TABLE public.audit_logs ADD COLUMN user_public_id text;
COMMENT ON COLUMN public.audit_logs.user_public_id IS
  'The public ID of who acted. It is copied here because it must stay after that user is deleted.';
CREATE INDEX idx_audit_logs_user_public_id_created_at ON public.audit_logs (user_public_id, created_at);

CREATE FUNCTION public.set_audit_public_ids()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_entity_id uuid := CASE WHEN pg_input_is_valid(NEW.entity_id, 'uuid') THEN NEW.entity_id::uuid END;
BEGIN
  NEW.user_public_id := (SELECT public_id FROM public.profiles WHERE id = NEW.user_id);
  NEW.entity_id := COALESCE(
    CASE NEW.entity_type
      WHEN 'user' THEN (SELECT public_id FROM public.profiles WHERE id = v_entity_id)
      WHEN 'organization' THEN (SELECT public_id FROM public.organizations WHERE id = v_entity_id)
    END,
    NEW.entity_id
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_audit_public_ids() FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON FUNCTION public.set_audit_public_ids() IS
  'Writes who acted, and the user or organization acted on, with their public IDs. Every writer passes the internal ID.';
CREATE TRIGGER set_public_ids BEFORE INSERT ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.set_audit_public_ids();

-- replaces get_admin_users from 20261228091511_give_each_user_a_short_id.sql
CREATE OR REPLACE FUNCTION public.get_admin_users(p_page integer DEFAULT 1, p_page_size integer DEFAULT 20, p_search text DEFAULT ''::text, p_role text DEFAULT NULL::text, p_status text DEFAULT NULL::text, p_sort_by text DEFAULT 'created_at'::text, p_sort_dir text DEFAULT 'desc'::text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_safe_search      text;
  v_unaccent_search  text;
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

  WITH matching AS (
    SELECT p.id
    FROM public.profiles p
    WHERE p.deleted_at IS NULL
      AND (
        v_safe_search = '' OR (
          p.public_id = TRIM(p_search)
          OR public.immutable_unaccent(p.first_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.last_name) ILIKE '%' || v_unaccent_search || '%'
          OR public.immutable_unaccent(p.email) ILIKE '%' || v_unaccent_search || '%'
        )
      )
      AND (p_role IS NULL OR p.app_role = p_role)
      AND (
        p_status IS NULL
        OR (p_status = 'active' AND p.is_active = true)
        OR (p_status = 'deactivated' AND p.is_active = false)
      )
  ),
  counted AS (
    SELECT
      count(*) AS total,
      LEAST(p_page, GREATEST(CEIL(count(*)::numeric / p_page_size), 1))::int AS page
    FROM matching
  ),
  page_rows AS (
    SELECT
      p.id,
      p.public_id,
      p.email,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.app_role,
      p.is_active,
      p.created_at,
      p.updated_at,
      p.deactivated_at,
      au.last_sign_in_at,
      ua.last_active_at
    FROM matching
    JOIN public.profiles p ON p.id = matching.id
    LEFT JOIN auth.users au ON au.id = identity_private.supabase_subject(p.id)
    LEFT JOIN public.user_activity ua ON ua.user_id = p.id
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
    OFFSET (SELECT (page - 1)::bigint * p_page_size FROM counted)
  )
  SELECT
    (SELECT COALESCE(json_agg(row_to_json(page_rows)), '[]'::json) FROM page_rows),
    total,
    page
  INTO v_users, v_total, p_page
  FROM counted;

  v_max_page := GREATEST(CEIL(v_total::numeric / p_page_size), 1)::int;

  RETURN json_build_object(
    'data',        v_users,
    'total',       v_total,
    'page',        p_page,
    'page_size',   p_page_size,
    'total_pages', v_max_page
  );
END;
$function$;

COMMENT ON FUNCTION public.get_admin_users(integer, integer, text, text, text, text, text) IS
  'Paginated, sortable user listing for app admins. Accent-insensitive search via immutable_unaccent() on GIN-indexed columns, or by a whole public ID. Includes last_active_at (user_activity) and updated_at (profiles, used as avatar cache-bust token). SECURITY: last_sign_in_at is the only column of auth.users that may be returned; any other needs a security review. A page past the end returns the last page. Response: {data, total, page, page_size, total_pages}.';

DROP FUNCTION public.get_admin_audit_logs(text, integer, text, uuid, text, text, timestamptz, timestamptz, text);

-- replaces get_admin_audit_logs from 20261228092500_find_audit_entries_by_the_id_of_who_acted.sql
CREATE OR REPLACE FUNCTION public.get_admin_audit_logs(p_cursor text DEFAULT NULL::text, p_page_size integer DEFAULT 20, p_search text DEFAULT NULL::text, p_user_public_id text DEFAULT NULL::text, p_action text DEFAULT NULL::text, p_entity_type text DEFAULT NULL::text, p_date_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_date_to timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_cursor_ts      timestamptz;
  v_cursor_id      uuid;
  v_cursor_json    json;
  v_safe_size      int;
  v_safe_search    text;
  v_unaccent_search text;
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
  v_unaccent_search := public.immutable_unaccent(v_safe_search);

  IF p_cursor IS NULL THEN

    IF v_safe_search = '' AND p_user_public_id IS NULL AND p_action IS NULL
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
      WHERE (p_user_public_id IS NULL OR al.user_public_id = p_user_public_id)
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
          OR al.user_public_id = TRIM(p_search)
        )
        AND (p_user_public_id IS NULL OR al.user_public_id = p_user_public_id)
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
        AND (p_user_public_id IS NULL OR al.user_public_id = p_user_public_id)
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
      al.user_public_id,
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
          OR al.user_public_id = TRIM(p_search)
          OR al.user_id IN (
            SELECT id FROM public.profiles
            WHERE public.immutable_unaccent(first_name) ILIKE '%' || v_unaccent_search || '%'
               OR public.immutable_unaccent(last_name) ILIKE '%' || v_unaccent_search || '%'
               OR public.immutable_unaccent(email) ILIKE '%' || v_unaccent_search || '%'
          )
        )
      )
      AND (p_user_public_id IS NULL OR al.user_public_id = p_user_public_id)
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
$function$;

REVOKE ALL ON FUNCTION public.get_admin_audit_logs(text, integer, text, text, text, text, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_logs(text, integer, text, text, text, text, timestamptz, timestamptz) TO authenticated, service_role;

DROP FUNCTION public.open_my_organization(uuid);

-- replaces open_my_organization from 20261224223301_drop_old_organization_columns.sql
CREATE OR REPLACE FUNCTION public.open_my_organization(p_last_visited text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid    uuid := public.require_active_user();
  v_org_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = v_uid) THEN
    PERFORM 1 FROM public.profiles WHERE id = v_uid FOR UPDATE;
    PERFORM public.require_active_user();

    IF NOT EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = v_uid) THEN
      INSERT INTO public.organizations (name, created_by, updated_by)
      SELECT
        LEFT(COALESCE(NULLIF(TRIM(first_name), ''), split_part(email, '@', 1)), 85) || '''s organization',
        id,
        id
      FROM public.profiles
      WHERE id = v_uid
      RETURNING id INTO v_org_id;

      INSERT INTO public.organization_members (organization_id, user_id, org_role)
      VALUES (v_org_id, v_uid, 'owner');
    END IF;
  END IF;

  RETURN (
    SELECT o.public_id
    FROM public.my_memberships() mine
    JOIN public.organizations o ON o.id = mine.organization_id
    ORDER BY o.public_id IS NOT DISTINCT FROM p_last_visited DESC, o.created_at, o.id
    LIMIT 1
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.open_my_organization(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.open_my_organization(text) TO authenticated, service_role;
COMMENT ON FUNCTION public.open_my_organization(text) IS
  'The public ID of the Organization to land on: the last one visited while the caller still belongs to it, else the oldest of theirs. Creates an own one only for a person who never had a Membership, so whoever left them all gets null.';

DROP FUNCTION public.find_my_organization(uuid, text);

-- replaces find_my_organization from 20261228090835_give_each_organization_a_short_id.sql
CREATE OR REPLACE FUNCTION public.find_my_organization(p_public_id text)
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT json_build_object('id', o.id)
  FROM public.organizations o
  WHERE o.public_id = p_public_id
    AND o.id IN (SELECT mine.organization_id FROM public.my_memberships() mine);
$function$;

REVOKE ALL ON FUNCTION public.find_my_organization(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.find_my_organization(text) TO authenticated;

DROP FUNCTION public.answer_my_invitation(text, boolean);

-- replaces answer_my_invitation from 20261224003324_invite_people_to_an_organization.sql
CREATE OR REPLACE FUNCTION public.answer_my_invitation(p_code text, p_accept boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid        uuid := public.require_active_user();
  v_invitation public.organization_invitations := public.my_open_invitation(p_code);
  v_joined     boolean := false;
BEGIN
  IF p_accept IS NULL THEN
    RAISE EXCEPTION 'Accept or decline' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.organizations WHERE id = v_invitation.organization_id FOR NO KEY UPDATE;
  PERFORM 1 FROM public.profiles WHERE id = v_uid FOR NO KEY UPDATE;
  v_invitation := public.my_open_invitation(p_code);

  UPDATE public.organization_invitations
  SET accepted_at = CASE WHEN p_accept THEN now() END,
      revoked_at  = CASE WHEN p_accept THEN NULL ELSE now() END
  WHERE id = v_invitation.id;

  IF p_accept THEN
    INSERT INTO public.organization_members (organization_id, user_id, org_role)
    VALUES (v_invitation.organization_id, v_uid, v_invitation.org_role)
    ON CONFLICT (organization_id, user_id) WHERE deleted_at IS NULL DO NOTHING
    RETURNING true INTO v_joined;
  END IF;

  IF v_joined OR NOT p_accept THEN
    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
    VALUES (
      v_uid,
      CASE WHEN p_accept THEN 'organization.member_joined' ELSE 'organization.invitation_declined' END,
      'organization',
      v_invitation.organization_id::text,
      NULL,
      jsonb_build_object('invitation_id', v_invitation.id, 'org_role', v_invitation.org_role)
    );
  END IF;

  RETURN CASE WHEN p_accept THEN
    (SELECT public_id FROM public.organizations WHERE id = v_invitation.organization_id)
  END;
END;
$function$;

REVOKE ALL ON FUNCTION public.answer_my_invitation(text, boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.answer_my_invitation(text, boolean) TO authenticated, service_role;
COMMENT ON FUNCTION public.answer_my_invitation(text, boolean) IS
  'Accepts or declines, and returns the public ID of the Organization joined. It locks the Organization and then the Profile, in the order of a deactivation, and checks both again: a deactivation at the same moment would not see the new Membership and could leave the Organization without an active owner. A current Member keeps their Org Role.';

-- replaces update_member_role from 20261228193100_refuse_stale_organization_edits.sql
CREATE OR REPLACE FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid, p_expected_role text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id   uuid := (SELECT public.get_my_actor_id());
  v_caller_role text;
  v_target_role text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  IF p_new_role IS NULL OR p_new_role NOT IN ('owner', 'admin', 'member') THEN
    RAISE EXCEPTION 'Invalid role: %. Allowed: owner, admin, member', p_new_role
      USING ERRCODE = '22023';
  END IF;

  v_caller_role := public.lock_organization_as_member(p_org_id);
  IF v_caller_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  SELECT m.org_role INTO v_target_role
  FROM public.organization_members m
  JOIN public.profiles p ON p.id = m.user_id AND p.deleted_at IS NULL
  WHERE m.organization_id = p_org_id
    AND m.user_id = p_user_id
    AND m.deleted_at IS NULL;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF v_caller_role <> 'owner' AND (p_new_role = 'owner' OR v_target_role = 'owner' OR p_user_id = v_caller_id) THEN
    RAISE EXCEPTION 'Only owners can change an owner or their own role' USING ERRCODE = '42501';
  END IF;

  IF v_target_role IS DISTINCT FROM p_expected_role THEN
    RAISE EXCEPTION 'concurrent_modification'
      USING ERRCODE = '40001',
            DETAIL = json_build_object('current_role', v_target_role)::text;
  END IF;

  IF v_target_role <> p_new_role THEN
    IF v_target_role = 'owner' AND NOT public.has_other_active_owner(p_org_id, p_user_id) THEN
      RAISE EXCEPTION 'The organization needs another active owner first' USING ERRCODE = 'ORG01';
    END IF;

    UPDATE public.organization_members
    SET org_role = p_new_role
    WHERE organization_id = p_org_id
      AND user_id = p_user_id
      AND deleted_at IS NULL;

    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
    VALUES (
      v_caller_id,
      'organization.member_role_changed',
      'user',
      p_user_id::text,
      jsonb_build_object('org_role', v_target_role, 'org_id', (SELECT public_id FROM public.organizations WHERE id = p_org_id)),
      jsonb_build_object('org_role', p_new_role, 'org_id', (SELECT public_id FROM public.organizations WHERE id = p_org_id))
    );
  END IF;

  RETURN json_build_object('id', p_user_id, 'org_role', p_new_role, 'organization_id', p_org_id);
END;
$function$;

-- replaces remove_organization_member from 20261227035001_resolve_the_app_actor.sql
CREATE OR REPLACE FUNCTION public.remove_organization_member(p_org_id uuid, p_user_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id   uuid := (SELECT public.get_my_actor_id());
  v_leaves      boolean := p_user_id IS NOT DISTINCT FROM (SELECT public.get_my_actor_id());
  v_caller_role text;
  v_target_role text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;

  v_caller_role := public.lock_organization_as_member(p_org_id);
  IF NOT v_leaves AND v_caller_role NOT IN ('owner', 'admin') THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  SELECT org_role INTO v_target_role
  FROM public.organization_members
  WHERE organization_id = p_org_id
    AND user_id = p_user_id
    AND deleted_at IS NULL;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'User not found in organization' USING ERRCODE = 'P0002';
  END IF;

  IF v_target_role = 'owner' THEN
    IF v_caller_role <> 'owner' THEN
      RAISE EXCEPTION 'Only owners can remove an owner' USING ERRCODE = '42501';
    END IF;
    IF NOT public.has_other_active_owner(p_org_id, p_user_id) THEN
      RAISE EXCEPTION 'The organization needs another active owner first' USING ERRCODE = 'ORG01';
    END IF;
  END IF;

  UPDATE public.organization_members
  SET deleted_at = now(),
      deleted_by = v_caller_id
  WHERE organization_id = p_org_id
    AND user_id = p_user_id
    AND deleted_at IS NULL;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (
    v_caller_id,
    CASE WHEN v_leaves THEN 'organization.member_left' ELSE 'organization.member_removed' END,
    'user',
    p_user_id::text,
    jsonb_build_object('org_role', v_target_role, 'org_id', (SELECT public_id FROM public.organizations WHERE id = p_org_id)),
    NULL
  );

  RETURN json_build_object('id', p_user_id, 'organization_id', p_org_id);
END;
$function$;

DROP FUNCTION identity_private.set_public_id_generation(boolean);
DROP FUNCTION identity_private.set_public_id_output(text);
DROP FUNCTION identity_private.fill_organization_public_ids(integer);
DROP FUNCTION identity_private.fill_profile_public_ids(integer);
DROP FUNCTION identity_private.count_missing_public_ids();
DROP FUNCTION identity_private.find_profile(text);
DROP FUNCTION identity_private.is_id_selector(text);
DROP FUNCTION identity_private.set_public_id();
DROP FUNCTION identity_private.issue_public_id(text);
DROP FUNCTION identity_private.new_public_id(text);
